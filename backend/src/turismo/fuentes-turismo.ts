import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { LecturasCacheService } from '../infraestructura/cache/lecturas-cache.service.js';
import {
  ANCHO_GALERIA,
  ANCHO_PORTADA,
  interpretarImagen,
  interpretarImagenes,
  urlInformacionImagen,
  urlInformacionImagenes,
} from './adaptador/commons.js';
import { interpretarEventos, urlEventos } from './adaptador/gdacs.js';
import { ErrorFuente, type PedirJson } from './adaptador/pedir-json.js';
import { elegirCiudad, urlConsultaCiudades } from './adaptador/wikidata.js';
import { buscarGuia, type LugarBuscado } from './adaptador/wikivoyage.js';
import { unirEventos, VENTANA_EVENTOS_DIAS } from './dominio/eventos.js';

/** Token del cliente HTTP de las fuentes; las pruebas lo reemplazan por uno sin red. */
export const PEDIR_JSON_TURISMO = Symbol('PEDIR_JSON_TURISMO');

const DIA = 24 * 3600;
/** Política de caché: guía y Wikidata cambian poco; los eventos, por hora. */
export const TTL = {
  guia: 7 * DIA,
  wikidata: 7 * DIA,
  eventos: 3600,
  /** «No hay artículo/ciudad» es definitivo pero puede crearse: se vuelve a mirar al día. */
  ausente: DIA,
  /** Un fallo se recuerda poco: evita martillar una fuente caída o que pidió esperar. */
  falloMinimo: 60,
  falloMaximo: 15 * 60,
} as const;

type Resultado<T> =
  { ok: true; valor: T } | { ok: false; mensaje: string; reintentarEn: number };

/** Lo que se guarda de un fallo: sin el error original, solo su mensaje y la espera. */
function comoFallo(error: unknown): Resultado<never> {
  const reintentarEn =
    error instanceof ErrorFuente ? error.reintentarEnSegundos : 300;
  return {
    ok: false,
    mensaje: error instanceof Error ? error.message : 'Falla desconocida',
    reintentarEn: Math.min(
      Math.max(reintentarEn, TTL.falloMinimo),
      TTL.falloMaximo,
    ),
  };
}

/**
 * Fuentes externas del módulo turístico detrás de la caché de lecturas. Cada fuente
 * se cachea por separado: si una falla, el fallo se recuerda poco tiempo y el resto
 * de la página sigue. «Sin guía» solo se guarda cuando la fuente respondió que no hay;
 * una caída o un 429 nunca se confunde con ausencia.
 */
@Injectable()
export class FuentesTurismo {
  private readonly logger = new Logger(FuentesTurismo.name);

  constructor(
    @Inject(PEDIR_JSON_TURISMO) private readonly pedir: PedirJson,
    @Optional() private readonly cache?: LecturasCacheService,
  ) {}

  /** `iatas` con el aeropuerto principal (el más conectado) primero: desempata la ciudad. */
  ciudadWikidata(iatas: string[], nombreCatalogo: string) {
    const ordenados = [...iatas].sort();
    const [principal] = iatas;
    return this.consultar(
      'turismo-wikidata',
      { iatas: ordenados, nombreCatalogo, principal },
      (ciudad) => (ciudad ? TTL.wikidata : TTL.ausente),
      async () =>
        elegirCiudad(
          await this.pedir(urlConsultaCiudades(ordenados)),
          nombreCatalogo,
          principal,
        ),
    );
  }

  guia(lugar: LugarBuscado) {
    return this.consultar(
      // v2: la guía guarda las imágenes del artículo; las anteriores no las tienen.
      'turismo-guia-v2',
      lugar,
      (guia) => (guia ? TTL.guia : TTL.ausente),
      () => buscarGuia(lugar, this.pedir),
    );
  }

  /** Imagen de Commons al ancho pedido: la portada de la ficha o la miniatura del índice. */
  portada(archivo: string, ancho = ANCHO_PORTADA) {
    return this.consultar(
      'turismo-portada',
      { archivo, ancho },
      (portada) => (portada ? TTL.guia : TTL.ausente),
      async () =>
        interpretarImagen(
          await this.pedir(urlInformacionImagen(archivo, ancho)),
        ),
    );
  }

  /** Fotos aptas para la galería entre `archivos` (títulos normalizados), en un solo pedido. */
  galeria(archivos: string[]) {
    return this.consultar(
      'turismo-galeria',
      { archivos },
      () => TTL.guia,
      async () =>
        interpretarImagenes(
          await this.pedir(urlInformacionImagenes(archivos, ANCHO_GALERIA)),
        ),
    );
  }

  /**
   * Eventos de los últimos 30 días: naranjas y rojos de todo el mundo (compartidos por
   * todos los destinos) y, si se conoce el país, todos los de ese país.
   */
  async eventos(iso3: string | null, ahora = new Date()) {
    const hasta = new Date(ahora);
    const desde = new Date(ahora.getTime() - VENTANA_EVENTOS_DIAS * DIA * 1000);
    const dia = hasta.toISOString().slice(0, 10);
    const leer = (pais: string | null) =>
      this.consultar(
        'turismo-gdacs',
        { pais, dia },
        () => TTL.eventos,
        async () =>
          interpretarEventos(await this.pedir(urlEventos(desde, hasta, pais))),
      );
    const [globales, delPais] = await Promise.all([
      leer(null),
      iso3 ? leer(iso3) : [],
    ]);
    return unirEventos(globales, delPais);
  }

  private async consultar<T>(
    recurso: string,
    parametros: unknown,
    ttlExito: (valor: T) => number,
    cargar: () => Promise<T>,
  ): Promise<T> {
    const intentar = async (): Promise<Resultado<T>> => {
      try {
        const valor = await cargar();
        this.logger.debug(`${recurso}: respuesta de la fuente externa`);
        return { ok: true, valor };
      } catch (error) {
        this.logger.warn(`${recurso} no disponible: ${String(error)}`);
        return comoFallo(error);
      }
    };
    const resultado = this.cache
      ? await this.cache.leer(
          {
            dominios: [],
            recurso,
            parametros,
            ttlSegundos: (r: Resultado<T>) =>
              r.ok ? ttlExito(r.valor) : r.reintentarEn,
          },
          intentar,
        )
      : await intentar();
    if (!resultado.ok)
      throw new ErrorFuente(resultado.mensaje, true, resultado.reintentarEn);
    return resultado.valor;
  }
}
