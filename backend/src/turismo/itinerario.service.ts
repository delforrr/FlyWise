import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ANCHO_LISTADO, type Portada } from './adaptador/commons.js';
import type { GuiaDestino, LugarBuscado } from './adaptador/wikivoyage.js';
import { DestinosRepository } from './destinos.repository.js';
import { tituloArchivo } from './dominio/galeria.js';
import {
  armarItinerario,
  type AtraccionCandidata,
  type AtraccionRankeada,
  candidatasItinerario,
  type DiaItinerario,
  PARADAS_POR_DIA,
  rankearAtracciones,
} from './dominio/itinerario.js';
import { FuentesTurismo } from './fuentes-turismo.js';
import { aeropuertosDeCiudad, lugarDeGuia } from './lugar-turistico.js';

/**
 * Itinerario sugerido de una ciudad (RF-04.2): las atracciones de la guía de Wikivoyage
 * con ubicación, rankeadas por popularidad en Wikidata y agrupadas por día según las
 * distancias de PostGIS. Todas las fuentes ya están en la caché de la ficha.
 */
@Injectable()
export class ItinerarioService {
  private readonly logger = new Logger(ItinerarioService.name);

  constructor(
    private readonly repository: DestinosRepository,
    private readonly fuentes: FuentesTurismo,
  ) {}

  async itinerario(iata: string, dias: number) {
    const aeropuertos = await aeropuertosDeCiudad(
      this.repository,
      iata.toUpperCase(),
    );
    const [principal] = aeropuertos;
    const wikidata = await this.fuentes
      .ciudadWikidata(
        aeropuertos.map((a) => a.iata),
        principal.ciudad,
      )
      .catch(() => null);
    const lugar = lugarDeGuia(principal, wikidata);
    const guia = await this.fuentes.guia(lugar).catch((error: unknown) => {
      this.logger.warn(`Itinerario sin guía: ${String(error)}`);
      throw new ServiceUnavailableException(
        'La guía de Wikivoyage no respondió; probá en unos minutos',
      );
    });
    const usada = await this.conUbicaciones(guia, lugar);
    return {
      ciudad: wikidata?.nombre ?? principal.ciudad,
      dias,
      guia: usada && {
        titulo: usada.guia.titulo,
        url: usada.guia.url,
        idioma: usada.guia.idioma,
        licencia: usada.guia.licencia,
      },
      itinerario: usada ? await this.armar(usada.candidatas, dias) : [],
    };
  }

  /**
   * La guía en español suele listar sin coordenadas (Buenos Aires, por ejemplo); en ese
   * caso se prueba la inglesa, que casi siempre las trae. Es la misma caché de guías.
   */
  private async conUbicaciones(guia: GuiaDestino | null, lugar: LugarBuscado) {
    if (!guia) return null;
    const candidatas = candidatasItinerario(guia.secciones);
    if (candidatas.length || guia.idioma === 'en') return { guia, candidatas };
    const inglesa = await this.fuentes
      .guia({ ...lugar, articulos: { es: null, en: lugar.articulos?.en } })
      .catch(() => null);
    const enIngles = inglesa ? candidatasItinerario(inglesa.secciones) : [];
    return enIngles.length && inglesa
      ? { guia: inglesa, candidatas: enIngles }
      : { guia, candidatas };
  }

  private async armar(candidatas: AtraccionCandidata[], dias: number) {
    const sitelinks = await this.popularidad(candidatas);
    const elegidas = rankearAtracciones(candidatas, sitelinks).slice(
      0,
      dias * PARADAS_POR_DIA,
    );
    const matriz = await this.repository.matrizDistanciasKm(elegidas);
    const itinerario = armarItinerario(elegidas, dias, (a, b) => matriz[a][b]);
    const fotos = await this.fotos(elegidas);
    return itinerario.map((dia) => conFotos(dia, fotos));
  }

  /** Sin Wikidata el itinerario sale igual, con el orden de la guía. */
  private async popularidad(candidatas: { wikidata: string | null }[]) {
    const ids = candidatas.flatMap((c) => c.wikidata ?? []);
    if (!ids.length) return {};
    return this.fuentes.popularidadEntidades(ids).catch((error: unknown) => {
      this.logger.warn(`Popularidad sin datos: ${String(error)}`);
      return {};
    });
  }

  /** Foto de cada parada por su archivo o el de su entidad; son un adorno y pueden faltar. */
  private async fotos(paradas: AtraccionRankeada[]) {
    try {
      const sinArchivo = paradas.flatMap((p) =>
        !p.archivo && p.wikidata ? [p.wikidata] : [],
      );
      const deEntidad = sinArchivo.length
        ? await this.fuentes.imagenesEntidades(sinArchivo)
        : {};
      const porParada = new Map(
        paradas.flatMap((p) => {
          const archivo =
            p.archivo ?? (p.wikidata ? deEntidad[p.wikidata] : null);
          return archivo ? [[p.nombre, tituloArchivo(archivo)] as const] : [];
        }),
      );
      const imagenes = porParada.size
        ? await this.fuentes.galeria(
            [...new Set(porParada.values())],
            ANCHO_LISTADO,
          )
        : {};
      return new Map(
        [...porParada].map(([nombre, archivo]) => [nombre, imagenes[archivo]]),
      );
    } catch (error) {
      this.logger.warn(`Fotos del itinerario sin datos: ${String(error)}`);
      return new Map<string, Portada | undefined>();
    }
  }
}

/** Lo que se publica de cada parada: su foto resuelta, sin el archivo ni la entidad. */
function conFotos(dia: DiaItinerario, fotos: Map<string, Portada | undefined>) {
  return {
    ...dia,
    paradas: dia.paradas.map((parada) => {
      const publica: Partial<typeof parada> = { ...parada };
      delete publica.archivo;
      delete publica.wikidata;
      return {
        ...(publica as Omit<typeof parada, 'archivo' | 'wikidata'>),
        wikidataUrl: parada.wikidata
          ? `https://www.wikidata.org/wiki/${parada.wikidata}`
          : null,
        imagen: fotos.get(parada.nombre) ?? null,
      };
    }),
  };
}
