import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { LecturasCacheService } from '../infraestructura/cache/lecturas-cache.service.js';
import { OtpService } from '../operaciones/otp/otp.service.js';
import {
  ANCHO_LISTADO,
  ANCHO_MINIATURA,
  type Portada,
} from './adaptador/commons.js';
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
import { mesesAgradables } from './dominio/clima.js';
import { eventosCercanos } from './dominio/eventos.js';
import {
  archivosDeListados,
  entidadesSinArchivo,
  listadosConFotos,
} from './dominio/fotos-listados.js';
import { armarGaleria, candidatasGaleria } from './dominio/galeria.js';
import { FuentesTurismo } from './fuentes-turismo.js';
import { completarConPlazo } from './resumen-ciudades.js';

/** Bloques de la página que dependen de una fuente y pueden faltar sin ocultar el resto. */
export type BloqueDestino =
  'datos' | 'guia' | 'portada' | 'galeria' | 'eventos' | 'clima' | 'llegadas';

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
 * Lo que se publica de la guía: las imágenes del artículo van como galería resuelta y
 * cada listado lleva su foto en lugar del archivo y la entidad con que se buscó.
 */
function guiaPublica(guia: GuiaDestino, fotos: FotosListados) {
  const publica: Omit<GuiaDestino, 'archivos'> & Partial<GuiaDestino> = {
    ...guia,
  };
  delete publica.archivos;
  return {
    ...publica,
    secciones: guia.secciones.map((seccion) => ({
      ...seccion,
      listados: listadosConFotos(
        seccion.listados,
        fotos.deEntidad,
        fotos.imagenes,
      ),
    })),
  };
}

interface FotosListados {
  deEntidad: Record<string, string>;
  imagenes: Record<string, Portada>;
}
const SIN_FOTOS: FotosListados = { deEntidad: {}, imagenes: {} };

/**
 * La portada de la ficha es la foto de la ciudad (P18): ocupa media pantalla y el banner
 * de Wikivoyage (7:1) se vería borroso. El banner queda si no hay foto.
 */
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
    const [guiaCompleta, portada, eventos, clima] = await Promise.all([
      intentar('guia', this.guia(principal, wikidata)),
      archivoPortada
        ? intentar('portada', this.fuentes.portada(archivoPortada))
        : null,
      intentar('eventos', this.eventos(principal, wikidata, centro)),
      intentar('clima', this.clima(centro)),
    ]);
    const [galeria, fotosListados] = await Promise.all([
      intentar(
        'galeria',
        this.galeria(guiaCompleta?.archivos ?? [], wikidata, archivoPortada),
      ),
      this.fotosListados(guiaCompleta),
    ]);
    return {
      ciudad: this.ciudad(aeropuertos, centro, wikidata),
      portada,
      galeria,
      guia: guiaCompleta && guiaPublica(guiaCompleta, fotosListados),
      datosPracticos: wikidata && {
        ...wikidata.datos,
        fuente: 'Wikidata' as const,
        licencia: 'CC0 1.0' as const,
        url: `https://www.wikidata.org/wiki/${wikidata.id}`,
      },
      eventos,
      clima,
      llegadas,
      errores: errores.sort(),
    };
  }

  /**
   * El pronóstico es el bloque; si solo faltan los promedios históricos, el bloque se
   * muestra sin «mejor época».
   */
  private async clima(centro: { lat: number; lon: number }) {
    const [pronostico, mensual] = await Promise.all([
      this.fuentes.pronostico(centro),
      this.fuentes.climaMensual(centro).catch((error: unknown) => {
        this.logger.warn(`Clima mensual sin datos: ${String(error)}`);
        return null;
      }),
    ]);
    return {
      ...pronostico,
      mensual,
      mejorEpoca: mensual?.length ? mesesAgradables(mensual) : null,
      fuente: 'Open-Meteo' as const,
      licencia: 'CC BY 4.0' as const,
      url: 'https://open-meteo.com/',
    };
  }

  /**
   * Fotos de las atracciones visibles: la que trae el listado o la de su entidad en
   * Wikidata. Son un adorno de la guía: si fallan, los listados siguen sin foto.
   */
  private async fotosListados(
    guia: GuiaDestino | null,
  ): Promise<FotosListados> {
    if (!guia) return SIN_FOTOS;
    try {
      const entidades = entidadesSinArchivo(guia.secciones);
      const deEntidad = entidades.length
        ? await this.fuentes.imagenesEntidades(entidades)
        : {};
      const archivos = archivosDeListados(guia.secciones, deEntidad);
      const imagenes = archivos.length
        ? await this.fuentes.galeria(archivos, ANCHO_LISTADO)
        : {};
      return { deEntidad, imagenes };
    } catch (error) {
      this.logger.warn(`Fotos de atracciones sin datos: ${String(error)}`);
      return SIN_FOTOS;
    }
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
