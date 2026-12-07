import { createHash } from 'node:crypto';
import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { RedisService } from '../redis/redis.service.js';
import { alCambiar, type DominioCache } from './cambios-publicados.js';

/** Súbela si cambia la forma de un valor cacheado: las claves viejas dejan de leerse. */
const VERSION_CONTRATO = 1;
/** Una caída de Redis no puede costar más que esto por lectura. */
const LIMITE_REDIS_MS = 250;
/** Tras un fallo se omite la caché este tiempo, para no pagar el límite en cada lectura. */
const PAUSA_TRAS_FALLO_MS = 5000;
/** Pausa tras una invalidación perdida si aún no se pidió ningún TTL. */
const DEFAULT_PAUSA_TRAS_INVALIDACION_MS = 120_000;
/** Redis es compartido con BullMQ y sesiones (noeviction): una entrada no puede ser grande. */
const MAX_BYTES_ENTRADA = 256 * 1024;

export interface OpcionesLecturaCacheada<T = unknown> {
  /**
   * Dominios cuyo cambio invalida la lectura; sus generaciones viajan junto al valor.
   * Vacío para datos externos que ningún escritor propio cambia: rige solo el TTL.
   */
  dominios: DominioCache[];
  recurso: string;
  /** Solo parámetros ya normalizados y de cardinalidad acotada por quien llama. */
  parametros: unknown;
  /**
   * Techo de antigüedad si falla un aviso de invalidación; no sustituye al aviso. Sin
   * dominios es la vigencia del valor, y puede depender de él (p. ej. un fallo vive menos).
   */
  ttlSegundos: number | ((valor: T) => number);
}

interface EstadisticasCache {
  aciertos: number;
  fallos: number;
  omitidas: number;
  errores: number;
}

function canonico(valor: unknown): unknown {
  if (Array.isArray(valor)) return valor.map(canonico);
  if (valor && typeof valor === 'object')
    return Object.fromEntries(
      Object.entries(valor)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([k, v]) => [k, canonico(v)]),
    );
  return valor;
}

type OyenteInvalidacion = (
  dominio: DominioCache,
  generacion: number,
) => Promise<void>;

const claveGeneracion = (dominio: DominioCache) => `cache:gen:${dominio}`;

/**
 * Cache-aside para lecturas públicas medidas. Coherencia: cada valor se guarda
 * con la generación de sus dominios y solo se sirve si coincide con la vigente; el
 * escritor la incrementa tras el commit. Un lector que empezó antes de la promoción
 * no guarda su resultado si la generación cambió mientras leía, así que nunca deja
 * una revisión vieja como vigente. Hay UNA clave por variante (la generación no
 * forma parte de la clave), así que muchas invalidaciones seguidas, por ejemplo una
 * importación por lotes, no acumulan claves huérfanas en un Redis sin expulsión.
 * Si Redis falla se lee de la base; esto no se aplica a sesiones ni autenticación.
 */
@Injectable()
export class LecturasCacheService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LecturasCacheService.name);
  private readonly enVuelo = new Map<string, Promise<unknown>>();
  private pausadaHasta = 0;
  /** Mayor TTL pedido hasta ahora: cuánto puede vivir un valor guardado antes de un fallo. */
  private ttlMaximoMs = 0;
  private darDeBaja?: () => void;
  private readonly trasInvalidar = new Set<OyenteInvalidacion>();
  private readonly contadores: EstadisticasCache = {
    aciertos: 0,
    fallos: 0,
    omitidas: 0,
    errores: 0,
  };

  constructor(private readonly redis: RedisService) {}

  onModuleInit() {
    this.darDeBaja = alCambiar((dominio) => this.invalidar(dominio));
  }

  onModuleDestroy() {
    this.darDeBaja?.();
  }

  /**
   * Avisa tras subir la generación de un dominio (con el valor nuevo). Es el gancho del
   * calentamiento: debe correr después del INCR para que lo precalculado ya use la nueva.
   */
  alInvalidar(oyente: OyenteInvalidacion): () => void {
    this.trasInvalidar.add(oyente);
    return () => {
      this.trasInvalidar.delete(oyente);
    };
  }

  /** Generación vigente del dominio (0 si nunca se invalidó). */
  async generacion(dominio: DominioCache): Promise<number> {
    const [valor] = await this.leerGeneraciones([dominio]);
    return Number(valor);
  }

  estadisticas(): EstadisticasCache {
    return { ...this.contadores };
  }

  async leer<T>(
    opciones: OpcionesLecturaCacheada<T>,
    cargar: () => Promise<T>,
  ): Promise<T> {
    if (Date.now() < this.pausadaHasta) {
      this.contadores.omitidas++;
      return cargar();
    }
    let generaciones: string[];
    try {
      generaciones = await this.leerGeneraciones(opciones.dominios);
    } catch (error) {
      this.registrarFallo(error);
      return cargar();
    }
    // Solo las lecturas invalidables por un aviso cuentan para la pausa tras un INCR perdido.
    if (opciones.dominios.length && typeof opciones.ttlSegundos === 'number')
      this.ttlMaximoMs = Math.max(
        this.ttlMaximoMs,
        opciones.ttlSegundos * 1000,
      );
    const clave = this.clave(opciones);
    // Un solo lector por clave y generación rellena a la vez: evita avalanchas sobre la base.
    const lectura = `${clave}@${generaciones.join('.')}`;
    const enCurso = this.enVuelo.get(lectura);
    if (enCurso) return enCurso as Promise<T>;
    const trabajo = this.resolver(
      opciones,
      clave,
      generaciones,
      cargar,
    ).finally(() => this.enVuelo.delete(lectura));
    this.enVuelo.set(lectura, trabajo);
    return trabajo;
  }

  /** Sube la generación del dominio: lo guardado con la anterior deja de servirse. */
  private async invalidar(dominio: DominioCache): Promise<void> {
    let generacion: number;
    try {
      generacion = await this.conLimite(
        this.redis.getClient().incr(claveGeneracion(dominio)),
      );
    } catch (error) {
      // Sin el INCR lo guardado seguiría vigente hasta su TTL (con noeviction y la
      // memoria llena Redis rechaza justo esta escritura). Se omite la caché ese
      // tiempo para que ninguna lectura sirva un valor anterior al cambio.
      this.registrarFallo(
        error,
        this.ttlMaximoMs || DEFAULT_PAUSA_TRAS_INVALIDACION_MS,
      );
      return;
    }
    this.logger.debug(`Invalidado ${dominio}, generación ${generacion}`);
    // Un calentador caído no rompe la invalidación ya hecha: el primer lector rellena.
    await Promise.allSettled(
      [...this.trasInvalidar].map((oyente) => oyente(dominio, generacion)),
    );
  }

  private async resolver<T>(
    opciones: OpcionesLecturaCacheada<T>,
    clave: string,
    generaciones: string[],
    cargar: () => Promise<T>,
  ): Promise<T> {
    try {
      const guardado = await this.conLimite(this.redis.getClient().get(clave));
      if (guardado !== null) {
        const entrada = JSON.parse(guardado) as { g: string; v: T };
        if (entrada.g === generaciones.join('.')) {
          this.contadores.aciertos++;
          return entrada.v;
        }
      }
    } catch (error) {
      this.registrarFallo(error);
    }
    this.contadores.fallos++;
    this.logger.debug(`Sin entrada vigente para ${opciones.recurso}`);
    const valor = await cargar();
    await this.guardar(opciones, clave, generaciones, valor);
    return valor;
  }

  private async guardar<T>(
    opciones: OpcionesLecturaCacheada<T>,
    clave: string,
    leidas: string[],
    valor: T,
  ) {
    if (valor === undefined) return;
    const ttl =
      typeof opciones.ttlSegundos === 'function'
        ? opciones.ttlSegundos(valor)
        : opciones.ttlSegundos;
    if (!(ttl > 0)) return;
    const texto = JSON.stringify({ g: leidas.join('.'), v: valor });
    if (Buffer.byteLength(texto) > MAX_BYTES_ENTRADA) return;
    try {
      // Si hubo una promoción mientras se leía, este valor puede ser de la revisión anterior:
      // no se guarda para no pisar con él una entrada ya renovada.
      const actuales = await this.leerGeneraciones(opciones.dominios);
      if (actuales.join('.') !== leidas.join('.')) return;
      await this.conLimite(
        this.redis.getClient().set(clave, texto, 'EX', Math.ceil(ttl)),
      );
    } catch (error) {
      this.registrarFallo(error);
    }
  }

  private async leerGeneraciones(dominios: DominioCache[]) {
    if (!dominios.length) return [];
    const valores = await this.conLimite(
      this.redis.getClient().mget(dominios.map(claveGeneracion)),
    );
    return valores.map((valor) => valor ?? '0');
  }

  private clave(
    opciones: Pick<OpcionesLecturaCacheada, 'recurso' | 'parametros'>,
  ) {
    const huella = createHash('sha256')
      .update(JSON.stringify(canonico(opciones.parametros)))
      .digest('hex')
      .slice(0, 24);
    return `cache:v${VERSION_CONTRATO}:${opciones.recurso}:${huella}`;
  }

  private async conLimite<T>(operacion: Promise<T>): Promise<T> {
    let temporizador: NodeJS.Timeout | undefined;
    const limite = new Promise<never>((_, rechazar) => {
      temporizador = setTimeout(
        () => rechazar(new Error('Redis no respondió a tiempo')),
        LIMITE_REDIS_MS,
      );
    });
    try {
      return await Promise.race([operacion, limite]);
    } finally {
      clearTimeout(temporizador);
      // La operación pudo perder la carrera; su rechazo tardío no debe quedar sin atender.
      operacion.catch(() => undefined);
    }
  }

  private registrarFallo(error: unknown, pausaMs = PAUSA_TRAS_FALLO_MS) {
    this.contadores.errores++;
    if (Date.now() >= this.pausadaHasta)
      this.logger.warn(
        `Caché de lecturas no disponible; se consulta la base (${error instanceof Error ? error.message : 'error'})`,
      );
    this.pausadaHasta = Math.max(this.pausadaHasta, Date.now() + pausaMs);
  }
}
