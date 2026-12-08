import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { LecturasCacheService } from '../infraestructura/cache/lecturas-cache.service.js';
import { OtpService } from '../operaciones/otp/otp.service.js';
import type { CiudadWikidata } from './adaptador/wikidata.js';
import { DestinosRepository } from './destinos.repository.js';
import {
  centroCiudad,
  ordenarLlegadas,
  resolverCiudad,
  type AeropuertoCiudad,
} from './dominio/destino.js';
import { eventosCercanos } from './dominio/eventos.js';
import { FuentesTurismo } from './fuentes-turismo.js';

/** Bloques de la página que dependen de una fuente y pueden faltar sin ocultar el resto. */
export type BloqueDestino =
  'datos' | 'guia' | 'portada' | 'eventos' | 'llegadas';

const LIMITE_BUSQUEDA = 10;
const LIMITE_DESTACADOS = 12;
const nombresPaisEn = new Intl.DisplayNames(['en'], { type: 'region' });

function paisEnIngles(iso2: string | null) {
  try {
    return iso2 ? (nombresPaisEn.of(iso2.toUpperCase()) ?? null) : null;
  } catch {
    return null;
  }
}

/**
 * Módulo turístico: la ciudad sale del catálogo (agrupa sus aeropuertos) y cada bloque
 * de la página viene de su fuente. Una fuente que falla se informa en `errores` y deja
 * su bloque en null; el resto se muestra igual.
 */
@Injectable()
export class DestinosService {
  private readonly logger = new Logger(DestinosService.name);

  constructor(
    private readonly repository: DestinosRepository,
    private readonly fuentes: FuentesTurismo,
    private readonly otp: OtpService,
    @Optional() private readonly cache?: LecturasCacheService,
  ) {}

  /** Sin caché: el texto libre tiene cardinalidad abierta y la consulta es barata. */
  buscar(texto: string) {
    return this.repository.ciudades({
      texto: texto.trim(),
      limite: LIMITE_BUSQUEDA,
    });
  }

  destacados() {
    const leer = () =>
      this.repository.ciudades({ texto: '', limite: LIMITE_DESTACADOS });
    return this.cache
      ? this.cache.leer(
          {
            dominios: ['catalogo'],
            recurso: 'turismo-destacados',
            parametros: { limite: LIMITE_DESTACADOS },
            ttlSegundos: 3600,
          },
          leer,
        )
      : leer();
  }

  async consultar(iata: string, origen?: string) {
    const aeropuertos = await this.aeropuertos(iata.toUpperCase());
    const [principal] = aeropuertos;
    const errores: BloqueDestino[] = [];
    const intentar = <T>(bloque: BloqueDestino, trabajo: Promise<T>) =>
      trabajo.catch((error: unknown) => {
        errores.push(bloque);
        this.logger.warn(`Bloque ${bloque} sin datos: ${String(error)}`);
        return null;
      });
    const [wikidata, llegadas] = await Promise.all([
      intentar(
        'datos',
        this.fuentes.ciudadWikidata(
          aeropuertos.map((a) => a.iata),
          principal.ciudad,
        ),
      ),
      intentar('llegadas', this.llegadas(aeropuertos, origen?.toUpperCase())),
    ]);
    const centro = centroCiudad(aeropuertos, wikidata?.coordenadas ?? null);
    const [guia, portada, eventos] = await Promise.all([
      intentar('guia', this.guia(principal, wikidata)),
      wikidata?.archivoPortada
        ? intentar('portada', this.fuentes.portada(wikidata.archivoPortada))
        : null,
      intentar('eventos', this.eventos(principal, wikidata, centro)),
    ]);
    return {
      ciudad: this.ciudad(aeropuertos, centro, wikidata),
      portada,
      guia,
      datosPracticos: wikidata && {
        ...wikidata.datos,
        fuente: 'Wikidata' as const,
        licencia: 'CC0 1.0' as const,
        url: `https://www.wikidata.org/wiki/${wikidata.id}`,
      },
      eventos,
      llegadas,
      errores: errores.sort(),
    };
  }

  private async aeropuertos(iata: string) {
    const resuelta = resolverCiudad(
      await this.repository.aeropuertosDeCiudad(iata),
    );
    if (resuelta.tipo === 'ambigua')
      throw new ConflictException(
        `El código ${iata} corresponde a más de un aeropuerto`,
      );
    if (resuelta.tipo === 'inexistente')
      throw new NotFoundException(
        `Aeropuerto con código ${iata} no encontrado`,
      );
    return resuelta.aeropuertos;
  }

  private ciudad(
    aeropuertos: AeropuertoCiudad[],
    centro: { lat: number; lon: number },
    wikidata: CiudadWikidata | null,
  ) {
    const [principal] = aeropuertos;
    return {
      iata: principal.iata,
      nombre: wikidata?.nombre ?? principal.ciudad,
      pais: principal.pais,
      codigoIsoPais: principal.codigoIsoPais,
      centro,
      aeropuertos: aeropuertos.map(
        ({ id, iata, nombre, latitud, longitud }) => ({
          id,
          iata,
          nombre,
          latitud,
          longitud,
        }),
      ),
    };
  }

  private guia(principal: AeropuertoCiudad, wikidata: CiudadWikidata | null) {
    return this.fuentes.guia({
      ciudad: principal.ciudad,
      paisEs: principal.pais,
      paisEn: paisEnIngles(principal.codigoIsoPais),
      // Con Wikidata se usan sus enlaces exactos (o se sabe que no hay artículo).
      ...(wikidata && { articulos: wikidata.articulos }),
    });
  }

  private async eventos(
    principal: AeropuertoCiudad,
    wikidata: CiudadWikidata | null,
    centro: { lat: number; lon: number },
  ) {
    const ahora = new Date();
    const todos = await this.fuentes.eventos(wikidata?.iso3 ?? null, ahora);
    const distancias = await this.repository.distanciasKm(centro, todos);
    return {
      fuente: 'GDACS' as const,
      url: 'https://www.gdacs.org/',
      eventos: eventosCercanos(todos, {
        distancias,
        paisIso2: principal.codigoIsoPais,
        ahora,
      }),
    };
  }

  /** Llegadas directas a cualquier aeropuerto de la ciudad, con el OTP-15 del último mes publicado. */
  private async llegadas(aeropuertos: AeropuertoCiudad[], origen?: string) {
    const leer = async () => {
      const directas = await this.repository.llegadasDirectas(
        aeropuertos.map((a) => a.id),
      );
      const puntualidad = await this.otp.leerPuntualidad({}, directas);
      return {
        periodo: puntualidad.periodo,
        origen: origen ?? null,
        llegadas: ordenarLlegadas(
          directas.map((llegada) => {
            const { otp15, nivel } = puntualidad.de(llegada).resultado;
            const destacada = Boolean(origen) && llegada.origenIata === origen;
            return { ...llegada, otp15, nivel, destacada };
          }),
        ),
      };
    };
    return this.cache
      ? this.cache.leer(
          {
            dominios: ['metricas', 'catalogo'],
            recurso: 'turismo-llegadas',
            parametros: { ids: aeropuertos.map((a) => a.id), origen },
            ttlSegundos: 300,
          },
          leer,
        )
      : leer();
  }
}
