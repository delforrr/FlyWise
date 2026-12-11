/** Lectura pura del wikitexto de Wikivoyage: secciones, introducción, prosa y listados. */

export interface ListadoTuristico {
  nombre: string;
  descripcion: string | null;
  url: string | null;
  /** Coordenadas WGS 84 del listado, si el artículo las trae y son válidas. */
  lat: number | null;
  lon: number | null;
  /** Foto del listado (`image=`) y su entidad de Wikidata, para buscarle foto si no la trae. */
  archivo?: string | null;
  wikidata?: string | null;
}

const LARGO_DESCRIPCION = 280;
const LARGO_PARRAFO = 600;

/** Secciones de nivel 2 (`== Título ==`) con su contenido, incluidas sus subsecciones. */
export function seccionesNivel2(wikitexto: string): Map<string, string> {
  const secciones = new Map<string, string>();
  const partes = wikitexto.split(/^==([^=].*?)==\s*$/m);
  for (let i = 1; i < partes.length; i += 2)
    secciones.set(partes[i].trim().toLowerCase(), partes[i + 1] ?? '');
  return secciones;
}

/**
 * Recorre `texto` y devuelve los tramos balanceados entre `abre` y `cierra` de primer
 * nivel, con su posición. Sirve para plantillas `{{…}}`, tablas `{|…|}` y archivos `[[…]]`.
 */
function bloques(texto: string, abre: string, cierra: string) {
  const encontrados: { inicio: number; fin: number }[] = [];
  let profundidad = 0;
  let inicio = -1;
  for (let i = 0; i < texto.length - 1; i++) {
    if (texto.startsWith(abre, i)) {
      if (profundidad++ === 0) inicio = i;
      i += abre.length - 1;
    } else if (texto.startsWith(cierra, i) && profundidad > 0) {
      if (--profundidad === 0)
        encontrados.push({ inicio, fin: i + cierra.length });
      i += cierra.length - 1;
    }
  }
  return encontrados;
}

/** Quita los bloques balanceados que cumplan `quitar` (todos si no se indica). */
function sinBloques(
  texto: string,
  abre: string,
  cierra: string,
  quitar: (bloque: string) => boolean = () => true,
) {
  let resultado = '';
  let desde = 0;
  for (const { inicio, fin } of bloques(texto, abre, cierra)) {
    if (!quitar(texto.slice(inicio, fin))) continue;
    resultado += texto.slice(desde, inicio);
    desde = fin;
  }
  return resultado + texto.slice(desde);
}

const ARCHIVO = /^\[\[\s*(archivo|file|imagen|image)\s*:/i;
const ARCHIVO_PREFIJO = /^\s*(archivo|file|imagen|image)\s*:/i;
const ENTIDADES: Record<string, string> = {
  '&nbsp;': ' ',
  '&mdash;': '—',
  '&ndash;': '–',
  '&amp;': '&',
  '&quot;': '"',
};

/** Opciones de formato de `[[File:…]]` (en inglés y en español) que no son la leyenda. */
const OPCION_ARCHIVO =
  /^(thumb|thumbnail|miniatura|miniaturadeimagen|mini|frame|framed|marco|frameless|sinmarco|border|borde|left|right|center|centre|none|izquierda|derecha|centro|ninguno|upright.*|vertical.*|\d*x?\d+\s*px|(alt|link|enlace|page|página|lang|class)\s*=.*)$/i;

/** Parte por `|` fuera de enlaces y plantillas anidados (la leyenda puede tener `[[a|b]]`). */
function partirPrimerNivel(texto: string): string[] {
  const partes = [''];
  let profundidad = 0;
  for (let i = 0; i < texto.length; i++) {
    const par = texto.slice(i, i + 2);
    if (par === '[[' || par === '{{') profundidad++;
    if (par === ']]' || par === '}}')
      profundidad = Math.max(0, profundidad - 1);
    if (texto[i] === '|' && profundidad === 0) partes.push('');
    else partes[partes.length - 1] += texto[i];
  }
  return partes;
}

export interface ArchivoArticulo {
  /** Nombre del archivo en Commons, sin prefijo y con espacios. */
  archivo: string;
  leyenda: string | null;
}

/**
 * Imágenes insertadas en el artículo (`[[File:…|thumb|leyenda]]`), en orden y sin repetir.
 * La leyenda es el último parámetro que no es una opción de formato.
 */
export function extraerArchivos(
  wikitexto: string,
  limite: number,
): ArchivoArticulo[] {
  const vistos = new Set<string>();
  const archivos: ArchivoArticulo[] = [];
  for (const { inicio, fin } of bloques(wikitexto, '[[', ']]')) {
    const bloque = wikitexto.slice(inicio, fin);
    if (!ARCHIVO.test(bloque)) continue;
    const [nombre, ...opciones] = partirPrimerNivel(bloque.slice(2, -2));
    const archivo = nombre
      .replace(ARCHIVO_PREFIJO, '')
      .replaceAll('_', ' ')
      .trim();
    if (!archivo || vistos.has(archivo)) continue;
    vistos.add(archivo);
    const leyenda = opciones
      .map((o) => o.trim())
      .filter((o) => o && !OPCION_ARCHIVO.test(o))
      .at(-1);
    archivos.push({
      archivo,
      leyenda: leyenda ? limpiarWikitexto(leyenda) || null : null,
    });
    if (archivos.length >= limite) break;
  }
  return archivos;
}

/** Quita marcado de wiki y HTML: enlaces, negritas, referencias, plantillas, archivos y etiquetas. */
export function limpiarWikitexto(texto: string): string {
  const sinEstructura = sinBloques(
    sinBloques(sinBloques(texto, '{{', '}}'), '{|', '|}'),
    '[[',
    ']]',
    (bloque) => ARCHIVO.test(bloque),
  );
  const plano = sinEstructura
    .replace(/<ref[^>]*\/>|<ref[^>]*>[\s\S]*?<\/ref>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/\[https?:\/\/\S+\s+([^\]]+)\]/g, '$1')
    .replace(/\[https?:\/\/[^\]]+\]/g, '')
    .replace(/'{2,}/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&[a-z]+;/g, (entidad) => ENTIDADES[entidad] ?? ' ')
    .replace(/\s+/g, ' ');
  return pulirPuntuacion(plano).trim();
}

/**
 * Quitar plantillas (pronunciaciones, conversiones) deja espacios ante la puntuación y
 * paréntesis vacíos: «(en ruso : Москва )», «( )». El guion doble es una raya.
 */
function pulirPuntuacion(texto: string): string {
  return texto
    .replace(/\s*--\s*/g, ' — ')
    .replace(/\(\s*[,;:]?\s*\)/g, '')
    .replace(/\(\s+/g, '(')
    .replace(/\s+([,.;:)])/g, '$1')
    .replace(/ {2,}/g, ' ');
}

function recortar(texto: string, largo = LARGO_DESCRIPCION): string {
  if (texto.length <= largo) return texto;
  const corte = texto.slice(0, largo);
  return `${corte.slice(0, corte.lastIndexOf(' ')).replace(/[,;:.]$/, '')}…`;
}

/** Cuerpos (sin llaves) de las plantillas de primer nivel. */
function plantillas(texto: string): string[] {
  return bloques(texto, '{{', '}}').map(({ inicio, fin }) =>
    texto.slice(inicio + 2, fin - 2),
  );
}

/** Parámetros `clave=valor` de una plantilla, ignorando los `|` de enlaces y plantillas internas. */
function parametros(cuerpo: string): Map<string, string> {
  const valores = new Map<string, string>();
  let profundidad = 0;
  let actual = '';
  const cerrar = () => {
    const igual = actual.indexOf('=');
    if (igual > 0)
      valores.set(
        actual.slice(0, igual).trim().toLowerCase(),
        actual.slice(igual + 1).trim(),
      );
    actual = '';
  };
  for (const caracter of cuerpo) {
    if (caracter === '{' || caracter === '[') profundidad++;
    if (caracter === '}' || caracter === ']') profundidad--;
    if (caracter === '|' && profundidad === 0) cerrar();
    else actual += caracter;
  }
  cerrar();
  return valores;
}

/** Plantillas de listado de es.wikivoyage y en.wikivoyage. */
const TIPOS_LISTADO = new Set([
  'ver',
  'hacer',
  'comer',
  'beber',
  'salir',
  'comprar',
  'dormir',
  'listado',
  'see',
  'do',
  'eat',
  'drink',
  'buy',
  'sleep',
  'listing',
]);
const primero = (valores: Map<string, string>, claves: string[]) =>
  claves.map((c) => valores.get(c)).find((v) => v && v.trim()) ?? null;

const ENTIDAD = /^Q\d+$/;
const PREFIJO_ARCHIVO = /^(?:file|image|archivo|imagen):/i;
const ES_FOTO = /\.(jpe?g|png|webp|tiff?)$/i;

/** `image=` de un listado: un archivo de Commons con o sin prefijo; solo fotos. */
function archivoListado(valores: Map<string, string>) {
  const archivo = primero(valores, ['image', 'imagen'])
    ?.replace(PREFIJO_ARCHIVO, '')
    .trim();
  return archivo && ES_FOTO.test(archivo) ? archivo : null;
}

function entidadListado(valores: Map<string, string>) {
  const id = primero(valores, ['wikidata'])?.trim().toUpperCase();
  return id && ENTIDAD.test(id) ? id : null;
}

/** Coordenada dentro de su rango, o null si falta o es inválida. */
function coordenada(valor: string | null, maximo: number): number | null {
  if (!valor) return null;
  const numero = Number(valor.replace(',', '.'));
  return Number.isFinite(numero) && Math.abs(numero) <= maximo ? numero : null;
}

/** Una sola coordenada no ubica nada: van las dos o ninguna. */
function ubicacion(valores: Map<string, string>) {
  const lat = coordenada(primero(valores, ['lat']), 90);
  const lon = coordenada(primero(valores, ['long', 'lon']), 180);
  return lat === null || lon === null ? { lat: null, lon: null } : { lat, lon };
}

function desdePlantilla(cuerpo: string): ListadoTuristico | null {
  const tipo = cuerpo.split('|', 1)[0].trim().toLowerCase();
  if (!TIPOS_LISTADO.has(tipo)) return null;
  const valores = parametros(cuerpo.slice(cuerpo.indexOf('|') + 1));
  const nombre = limpiarWikitexto(primero(valores, ['nombre', 'name']) ?? '');
  if (!nombre) return null;
  const descripcion = limpiarWikitexto(
    primero(valores, [
      'descripción',
      'descripcion',
      'content',
      'description',
    ]) ?? '',
  );
  const url = primero(valores, ['url']);
  return {
    nombre,
    descripcion: descripcion ? recortar(descripcion) : null,
    url: url && /^https?:\/\//.test(url) ? url : null,
    ...ubicacion(valores),
    archivo: archivoListado(valores),
    wikidata: entidadListado(valores),
  };
}

/** Viñetas sin plantilla: `* '''Nombre''' texto`. */
function desdeVinetas(seccion: string): ListadoTuristico[] {
  return seccion
    .split('\n')
    .filter((linea) => /^\*+\s*'''/.test(linea) && !linea.includes('{{'))
    .map((linea) => {
      const [, nombre = '', resto = ''] =
        /^\*+\s*'''(.+?)'''(.*)$/.exec(linea) ?? [];
      const descripcion = limpiarWikitexto(resto).replace(/^[\s,.:–-]+/, '');
      return {
        nombre: limpiarWikitexto(nombre),
        descripcion: descripcion ? recortar(descripcion) : null,
        url: null,
        lat: null,
        lon: null,
      };
    })
    .filter((l) => l.nombre);
}

/** Listados de una sección (plantillas de listado o, si no hay, viñetas en negrita), sin repetidos. */
export function extraerListados(
  seccion: string,
  limite: number,
): ListadoTuristico[] {
  const deplantillas = plantillas(seccion)
    .map(desdePlantilla)
    .filter((l): l is ListadoTuristico => l !== null);
  const listados = deplantillas.length ? deplantillas : desdeVinetas(seccion);
  const vistos = new Set<string>();
  return listados
    .filter(
      ({ nombre }) =>
        !vistos.has(nombre.toLowerCase()) && vistos.add(nombre.toLowerCase()),
    )
    .slice(0, limite);
}

/**
 * Párrafos de prosa de una sección (sin títulos, listas, tablas ni plantillas), recortados.
 * Sirve para secciones sin listados, como Seguridad.
 */
export function extraerParrafos(seccion: string, limite: number): string[] {
  return sinBloques(sinBloques(seccion, '{{', '}}'), '{|', '|}')
    .split(/\n\s*\n/)
    .map((bloque) =>
      bloque
        .split('\n')
        .filter((linea) => !/^\s*(=|\*|#|:|;)/.test(linea))
        .join(' '),
    )
    .map((bloque) => limpiarWikitexto(bloque))
    .filter((parrafo) => parrafo.length > 20)
    .slice(0, limite)
    .map((parrafo) => recortar(parrafo, LARGO_PARRAFO));
}

/**
 * Introducción del artículo: el parámetro `intro` de la cabecera (es.wikivoyage) o, si no
 * lo hay, la prosa anterior a la primera sección. Null si no queda texto útil.
 */
export function extraerIntroduccion(wikitexto: string): string | null {
  const cabecera = plantillas(wikitexto)
    .map((cuerpo) =>
      /^\s*top\s*(\||$)/i.test(cuerpo)
        ? parametros(cuerpo.slice(cuerpo.indexOf('|') + 1)).get('intro')
        : undefined,
    )
    .find((intro) => intro?.trim());
  const [parrafo] = extraerParrafos(
    cabecera ?? wikitexto.split(/^==[^=]/m, 1)[0],
    1,
  );
  return parrafo ?? null;
}
