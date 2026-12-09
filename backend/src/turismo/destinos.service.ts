import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { LecturasCacheService } from '../infraestructura/cache/lecturas-cache.service.js';
import { OtpService } from '../operaciones/otp/otp.service.js';
import { ANCHO_MINIATURA, type Portada } from './adaptador/commons.js';
import type { CiudadWikidata } from './adaptador/wikidata.js';
import type { GuiaDestino } from './adaptador/wikivoyage.js';
import { DestinosRepository } from './destinos.repository.js';
import {
  type CiudadDestino,
  centroCiudad,
  ordenarLlegadas,
  resolverCiudad,
  type AeropuertoCiudad,
} from './dominio/destino.js';
import { eventosCercanos } from './dominio/eventos.js';
import { armarGaleria, candidatasGaleria } from './dominio/galeria.js';
import { FuentesTurismo } from './fuentes-turismo.js';
import { completarConPlazo } from './resumen-ciudades.js';

/** Bloques de la página que dependen de una fuente y pueden faltar sin ocultar el resto. */
export type BloqueDestino =
  'datos' | 'guia' | 'portada' | 'galeria' | 'eventos' | 'llegadas';

const LIMITE_BUSQUEDA = 10;
const LIMITE_DESTACADOS = 12;
/** Consultas a Wikidata/Commons a la vez al completar el índice. */
const CONSULTAS_SIMULTANEAS = 3;
/** Espera máxima por las fotos: la búsqueda se tipea, las destacadas se leen una vez. */
const PLAZO_FOTOS_MS = { busqueda: 1500, destacados: 4000 } as const;

/** Lo que el índice suma a cada ciudad desde Wikidata y Commons. */
export interface ResumenCiudad {
  /** Nombre de Wikidata (en español si existe, si no en inglés). */
  nombreEs: string | null;
  foto: Portada | null;
}
const SIN_RESUMEN: ResumenCiudad = { nombreEs: null, foto: null };

/**
 * La portada de la ficha es la foto de la ciudad (P18): ocupa media pantalla y el banner
 * de Wikivoyage (7:1) se vería borroso. El banner queda si no hay foto. Las entradas de
 * caché anteriores a `archivoFoto` no lo traen.
 */
/** Las imágenes del artículo se publican como galería resuelta, no como nombres de archivo. */
function guiaPublica(guia: GuiaDestino): Omit<GuiaDestino, 'archivos'> {
  const publica = { ...guia };
  delete publica.archivos;
  return publica;
}

function archivoDePortada(wikidata: CiudadWikidata | null) {
  return wikidata?.archivoFoto ?? wikidata?.archivoPortada ?? null;
}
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
  async buscar(texto: string) {
    const ciudades = await this.repository.ciudades({
      texto: texto.trim(),
      limite: LIMITE_BUSQUEDA,
    });
    return this.conResumen(ciudades, PLAZO_FOTOS_MS.busqueda);
  }

  async destacados() {
    return this.conResumen(
      await this.ciudadesDestacadas(),
      PLAZO_FOTOS_MS.destacados,
    );
  }

  /**
   * Nombre y foto de cada ciudad, cacheados por ciudad en las fuentes (no en la lista):
   * una fuente caída deja la foto en null sin guardar el índice incompleto.
   */
  private async conResumen(ciudades: CiudadDestino[], plazoMs: number) {
    const resumenes = await completarConPlazo(ciudades, {
      limite: CONSULTAS_SIMULTANEAS,
      plazoMs,
      porDefecto: SIN_RESUMEN,
      completar: (ciudad) => this.resumen(ciudad),
    });
    return ciudades.map((ciudad, i) => ({ ...ciudad, ...resumenes[i] }));
  }

  private async resumen(ciudad: CiudadDestino): Promise<ResumenCiudad> {
    const wikidata = await this.fuentes.ciudadWikidata(
      ciudad.aeropuertos.map((a) => a.iata),
      ciudad.ciudad,
    );
    const archivo = archivoDePortada(wikidata);
    const foto = archivo
      ? await this.fuentes.portada(archivo, ANCHO_MINIATURA).catch(() => null)
      : null;
    return { nombreEs: wikidata?.nombre ?? null, foto };
  }

  private ciudadesDestacadas() {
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
    const archivoPortada = archivoDePortada(wikidata);
    const [guiaCompleta, portada, eventos] = await Promise.all([
      intentar('guia', this.guia(principal, wikidata)),
      archivoPortada
        ? intentar('portada', this.fuentes.portada(archivoPortada))
        : null,
      intentar('eventos', this.eventos(principal, wikidata, centro)),
    ]);
    const galeria = await intentar(
      'galeria',
      this.galeria(guiaCompleta?.archivos ?? [], wikidata, archivoPortada),
    );
    return {
      ciudad: this.ciudad(aeropuertos, centro, wikidata),
      portada,
      galeria,
      guia: guiaCompleta && guiaPublica(guiaCompleta),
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

  private async galeria(
    articulo: { archivo: string; leyenda: string | null }[],
    wikidata: CiudadWikidata | null,
    portada: string | null,
  ) {
    const candidatas = candidatasGaleria({
      articulo,
      fotoWikidata: wikidata?.archivoFoto ?? null,
      portada,
    });
    if (!candidatas.length) return [];
    const fotos = await this.fuentes.galeria(candidatas.map((c) => c.archivo));
    return armarGaleria(candidatas, fotos);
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
