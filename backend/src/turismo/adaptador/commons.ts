/** Wikimedia Commons: URL de la portada en tamaño de pantalla y su atribución. */

export interface Portada {
  url: string;
  ancho: number | null;
  alto: number | null;
  /** Página del archivo en Commons, con su licencia completa. */
  pagina: string;
  autor: string | null;
  licencia: string | null;
  licenciaUrl: string | null;
}

export const ANCHO_PORTADA = 1600;
/** Tarjetas del índice: uno de los anchos estándar de miniatura de Wikimedia. */
export const ANCHO_MINIATURA = 960;

export function urlInformacionImagen(archivo: string, ancho = ANCHO_PORTADA) {
  const url = new URL('https://commons.wikimedia.org/w/api.php');
  url.search = new URLSearchParams({
    action: 'query',
    titles: `File:${archivo}`,
    prop: 'imageinfo',
    iiprop: 'url|extmetadata',
    iiurlwidth: String(ancho),
    iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl',
    format: 'json',
    formatversion: '2',
  }).toString();
  return url.toString();
}

interface InfoImagen {
  thumburl?: string;
  thumbwidth?: number;
  thumbheight?: number;
  descriptionurl?: string;
  extmetadata?: Record<string, { value?: unknown } | undefined>;
}

function https(texto: string | null | undefined) {
  if (!texto) return null;
  try {
    const url = new URL(texto);
    return url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

/** Solo imágenes servidas por Wikimedia: la página las carga tal cual. */
function urlWikimedia(texto: string | undefined) {
  const url = https(texto);
  return url?.hostname.endsWith('.wikimedia.org') ? url.toString() : null;
}

/** Texto plano de un campo de extmetadata (Commons lo entrega con HTML). */
function textoPlano(meta: InfoImagen['extmetadata'], campo: string) {
  const crudo = meta?.[campo]?.value;
  if (typeof crudo !== 'string') return null;
  const texto = crudo
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return texto || null;
}

function atribucion(meta: InfoImagen['extmetadata']) {
  return {
    autor: textoPlano(meta, 'Artist'),
    licencia: textoPlano(meta, 'LicenseShortName'),
    licenciaUrl: https(textoPlano(meta, 'LicenseUrl'))?.toString() ?? null,
  };
}

function primeraImagen(respuesta: unknown): InfoImagen {
  const paginas =
    (respuesta as { query?: { pages?: { imageinfo?: InfoImagen[] }[] } })?.query
      ?.pages ?? [];
  return paginas[0]?.imageinfo?.[0] ?? {};
}

/** Portada del archivo, o null si Commons no lo tiene o la URL no es de Wikimedia. */
export function interpretarImagen(respuesta: unknown): Portada | null {
  const info = primeraImagen(respuesta);
  const url = urlWikimedia(info.thumburl);
  const pagina = urlWikimedia(info.descriptionurl);
  if (!url || !pagina) return null;
  return {
    url,
    ancho: info.thumbwidth ?? null,
    alto: info.thumbheight ?? null,
    pagina,
    ...atribucion(info.extmetadata),
  };
}
