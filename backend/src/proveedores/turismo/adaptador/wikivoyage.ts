import {
  extraerListados,
  seccionesNivel2,
  type ListadoTuristico,
} from './wikitexto.js';

export type Idioma = 'es' | 'en';

export interface GuiaDestino {
  fuente: 'Wikivoyage';
  licencia: 'CC BY-SA 4.0';
  idioma: Idioma;
  titulo: string;
  url: string;
  ver: ListadoTuristico[];
  hacer: ListadoTuristico[];
}

/** Lo que se sabe del lugar para buscar su artículo. */
export interface LugarBuscado {
  ciudad: string;
  paisEs: string;
  /** Nombre en inglés, para desambiguar en en.wikivoyage; null si no se conoce. */
  paisEn: string | null;
}

export type PedirJson = (url: string) => Promise<unknown>;

const SECCIONES: Record<Idioma, { ver: string; hacer: string }> = {
  es: { ver: 'ver', hacer: 'hacer' },
  en: { ver: 'see', hacer: 'do' },
};
const LISTADOS_POR_SECCION = 8;

function urlApi(idioma: Idioma, titulo: string) {
  const url = new URL(`https://${idioma}.wikivoyage.org/w/api.php`);
  url.search = new URLSearchParams({
    action: 'parse',
    page: titulo,
    prop: 'wikitext',
    redirects: '1',
    format: 'json',
    formatversion: '2',
  }).toString();
  return url.toString();
}

interface RespuestaParse {
  parse?: { title: string; wikitext: string };
}

/** Títulos a probar: primero el desambiguado por país (p. ej. «Córdoba (Argentina)»), luego la ciudad sola. */
function candidatos(idioma: Idioma, lugar: LugarBuscado) {
  const pais = idioma === 'es' ? lugar.paisEs : lugar.paisEn;
  return [...(pais ? [`${lugar.ciudad} (${pais})`] : []), lugar.ciudad];
}

async function guiaEn(
  idioma: Idioma,
  titulo: string,
  pedir: PedirJson,
): Promise<GuiaDestino | null> {
  const { parse } = (await pedir(urlApi(idioma, titulo))) as RespuestaParse;
  if (!parse) return null;
  const secciones = seccionesNivel2(parse.wikitext);
  const nombres = SECCIONES[idioma];
  const ver = extraerListados(
    secciones.get(nombres.ver) ?? '',
    LISTADOS_POR_SECCION,
  );
  const hacer = extraerListados(
    secciones.get(nombres.hacer) ?? '',
    LISTADOS_POR_SECCION,
  );
  // Un artículo sin Ver ni Hacer es una desambiguación o un esbozo: no sirve como guía.
  if (!ver.length && !hacer.length) return null;
  return {
    fuente: 'Wikivoyage',
    licencia: 'CC BY-SA 4.0',
    idioma,
    titulo: parse.title,
    url: `https://${idioma}.wikivoyage.org/wiki/${encodeURIComponent(parse.title.replaceAll(' ', '_'))}`,
    ver,
    hacer,
  };
}

/** Guía del lugar en español y, si no hay una útil, en inglés; null si ninguna sirve. */
export async function buscarGuia(
  lugar: LugarBuscado,
  pedir: PedirJson,
): Promise<GuiaDestino | null> {
  for (const idioma of ['es', 'en'] as const)
    for (const titulo of candidatos(idioma, lugar)) {
      const guia = await guiaEn(idioma, titulo, pedir);
      if (guia) return guia;
    }
  return null;
}
