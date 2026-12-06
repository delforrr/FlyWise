import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { RedisService } from '../../infraestructura/redis/redis.service.js';
import {
  URL_AVISOS_CANADA,
  indexarAvisos,
  type AvisoViaje,
  type IndiceAvisos,
} from './adaptador/avisos-canada.js';
import { pedirJson } from './adaptador/pedir-json.js';
import {
  buscarGuia,
  type GuiaDestino,
  type PedirJson,
} from './adaptador/wikivoyage.js';
import {
  DestinosRepository,
  type AeropuertoDestino,
} from './destinos.repository.js';

/** Las guías cambian poco: una semana; la ausencia de guía se reintenta al día. */
const TTL_GUIA = 7 * 24 * 3600;
const TTL_SIN_GUIA = 24 * 3600;
const TTL_AVISOS = 6 * 3600;
const CLAVE_AVISOS = 'turismo:avisos-canada:v1';
const claveGuia = (aeropuertoId: string) => `turismo:guia:v1:${aeropuertoId}`;

type Seccion = 'guia' | 'aviso';

/**
 * RF-04: información del destino desde fuentes públicas (Wikivoyage y avisos de viaje),
 * con caché larga en Redis. Una fuente caída no impide mostrar la otra.
 */
@Injectable()
export class DestinosService {
  private readonly logger = new Logger(DestinosService.name);
  /** Inyectable para pruebas; en producción es fetch con tiempo límite. */
  pedir: PedirJson = pedirJson;

  constructor(
    private readonly repository: DestinosRepository,
    private readonly redis: RedisService,
  ) {}

  async consultar(codigo: string) {
    const aeropuerto = await this.aeropuerto(codigo.trim().toUpperCase());
    const errores: Seccion[] = [];
    const avisos = await this.avisos().catch((error: unknown) => {
      this.registrarFallo('aviso', error, errores);
      return null;
    });
    const entrada = avisos?.get(aeropuerto.pais.codigoIso?.toUpperCase() ?? '');
    const guia = await this.guia(aeropuerto, entrada?.paisEn ?? null).catch(
      (error: unknown) => {
        this.registrarFallo('guia', error, errores);
        return null;
      },
    );
    return {
      aeropuerto: {
        iata: aeropuerto.iata,
        nombre: aeropuerto.nombre,
        ciudad: aeropuerto.ciudad,
        pais: aeropuerto.pais.nombre,
      },
      guia,
      aviso: entrada?.aviso ?? null,
      errores,
    };
  }

  private async aeropuerto(iata: string) {
    const encontrados = await this.repository.porIata(iata);
    if (encontrados.length > 1)
      throw new ConflictException(
        `El código ${iata} corresponde a más de un aeropuerto`,
      );
    if (!encontrados[0])
      throw new NotFoundException(
        `Aeropuerto con código ${iata} no encontrado`,
      );
    return encontrados[0];
  }

  private async avisos(): Promise<IndiceAvisos> {
    const guardado =
      await this.leer<[string, { aviso: AvisoViaje; paisEn: string }][]>(
        CLAVE_AVISOS,
      );
    if (guardado) return new Map(guardado);
    const indice = indexarAvisos(await this.pedir(URL_AVISOS_CANADA));
    await this.guardar(CLAVE_AVISOS, [...indice], TTL_AVISOS);
    return indice;
  }

  private async guia(aeropuerto: AeropuertoDestino, paisEn: string | null) {
    const clave = claveGuia(aeropuerto.id);
    const guardada = await this.leer<{ guia: GuiaDestino | null }>(clave);
    if (guardada) return guardada.guia;
    const guia = await buscarGuia(
      {
        ciudad: aeropuerto.ciudad ?? aeropuerto.nombre,
        paisEs: aeropuerto.pais.nombre,
        paisEn,
      },
      this.pedir,
    );
    await this.guardar(clave, { guia }, guia ? TTL_GUIA : TTL_SIN_GUIA);
    return guia;
  }

  /** Sin Redis la lectura sigue, solo que sin caché. */
  private async leer<T>(clave: string): Promise<T | null> {
    try {
      const valor = await this.redis.get(clave);
      return valor ? (JSON.parse(valor) as T) : null;
    } catch {
      return null;
    }
  }

  private async guardar(clave: string, valor: unknown, ttl: number) {
    try {
      await this.redis.set(clave, JSON.stringify(valor), ttl);
    } catch (error) {
      this.logger.warn(`No se pudo cachear ${clave}: ${String(error)}`);
    }
  }

  private registrarFallo(seccion: Seccion, error: unknown, errores: Seccion[]) {
    errores.push(seccion);
    this.logger.warn(`Fuente de ${seccion} no disponible: ${String(error)}`);
  }
}
