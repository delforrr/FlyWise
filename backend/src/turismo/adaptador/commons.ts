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

/**
 * Anchos estándar de miniatura de Wikimedia: otros se redondean hacia arriba en el
 * servidor (un pedido de 1600 px ya devolvía 1920), así que se piden estos directamente.
 */
export const ANCHO_PORTADA = 1920;
export const ANCHO_GALERIA = 1280;
export const ANCHO_MINIATURA = 960;
/** Foto de una atracción en su tarjeta: ocupa un tercio de la tarjeta, nunca a pantalla. */
export const ANCHO_LISTADO = 480;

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

/** Archivos por pedido que admite la API de Commons sin permisos especiales. */
export const MAXIMO_POR_PEDIDO = 50;

/** Información de varios archivos en un pedido, con tamaño y tipo para filtrar la galería. */
export function urlInformacionImagenes(archivos: string[], ancho: number) {
  const url = new URL('https://commons.wikimedia.org/w/api.php');
  url.search = new URLSearchParams({
    action: 'query',
    titles: archivos
      .slice(0, MAXIMO_POR_PEDIDO)
      .map((a) => `File:${a}`)
      .join('|'),
    prop: 'imageinfo',
    iiprop: 'url|size|mime|extmetadata',
    iiurlwidth: String(ancho),
    iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl',
    format: 'json',
    formatversion: '2',
  }).toString();
  return url.toString();
}

interface InfoConTamano extends InfoImagen {
  width?: number;
  height?: number;
  mime?: string;
}

interface PaginaArchivo {
  title?: string;
  imageinfo?: InfoConTamano[];
}

/** Lo que no luce en una galería de fotos: vectores, animaciones, panorámicas y miniaturas. */
const ANCHO_MINIMO_GALERIA = 800;
const PROPORCION_MAXIMA = 2.5;
function sirveParaGaleria({ width, height, mime }: InfoConTamano) {
  if (mime !== 'image/jpeg' && mime !== 'image/png' && mime !== 'image/webp')
    return false;
  if (!width || !height || width < ANCHO_MINIMO_GALERIA) return false;
  const proporcion = Math.max(width / height, height / width);
  return proporcion <= PROPORCION_MAXIMA;
}

/**
 * Fotos de una consulta por lotes, por nombre de archivo (sin «File:»). Commons normaliza
 * los títulos (primera letra mayúscula, espacios): la clave es el título que devolvió, que
 * coincide con `tituloArchivo` del dominio. Un objeto (no Map) para poder cachearlo.
 */
export function interpretarImagenes(
  respuesta: unknown,
): Record<string, Portada> {
  const paginas =
    (respuesta as { query?: { pages?: PaginaArchivo[] } })?.query?.pages ?? [];
  const fotos: Record<string, Portada> = {};
  for (const pagina of paginas) {
    const info = pagina.imageinfo?.[0];
    if (!pagina.title || !info || !sirveParaGaleria(info)) continue;
    const imagen = interpretarImagen({ query: { pages: [pagina] } });
    if (imagen) fotos[pagina.title.replace(/^File:/, '')] = imagen;
  }
  return fotos;
}
