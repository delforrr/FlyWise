/** Lectura pura del wikitexto de Wikivoyage: secciones y listados de atracciones. */

export interface ListadoTuristico {
  nombre: string;
  descripcion: string | null;
  url: string | null;
}

const LARGO_DESCRIPCION = 280;

/** Secciones de nivel 2 (`== Título ==`) con su contenido, incluidas sus subsecciones. */
export function seccionesNivel2(wikitexto: string): Map<string, string> {
  const secciones = new Map<string, string>();
  const partes = wikitexto.split(/^==([^=].*?)==\s*$/m);
  for (let i = 1; i < partes.length; i += 2)
    secciones.set(partes[i].trim().toLowerCase(), partes[i + 1] ?? '');
  return secciones;
}

/** Quita marcado de wiki y HTML: enlaces, negritas, referencias, plantillas y etiquetas. */
export function limpiarWikitexto(texto: string): string {
  return texto
    .replace(/<ref[^>]*\/>|<ref[^>]*>[\s\S]*?<\/ref>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\{\{[^{}]*\}\}/g, '')
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/\[https?:\/\/\S+\s+([^\]]+)\]/g, '$1')
    .replace(/\[https?:\/\/[^\]]+\]/g, '')
    .replace(/'{2,}/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function recortar(texto: string): string {
  if (texto.length <= LARGO_DESCRIPCION) return texto;
  const corte = texto.slice(0, LARGO_DESCRIPCION);
  return `${corte.slice(0, corte.lastIndexOf(' ')).replace(/[,;:.]$/, '')}…`;
}

/** Plantillas de primer nivel (`{{nombre|...}}`), respetando las anidadas. */
function plantillas(texto: string): string[] {
  const encontradas: string[] = [];
  let profundidad = 0;
  let inicio = -1;
  for (let i = 0; i < texto.length - 1; i++) {
    const par = texto.slice(i, i + 2);
    if (par === '{{') {
      if (profundidad++ === 0) inicio = i + 2;
      i++;
    } else if (par === '}}' && profundidad > 0) {
      if (--profundidad === 0) encontradas.push(texto.slice(inicio, i));
      i++;
    }
  }
  return encontradas;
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

const TIPOS_LISTADO = new Set([
  'ver',
  'hacer',
  'listado',
  'see',
  'do',
  'listing',
]);
const primero = (valores: Map<string, string>, claves: string[]) =>
  claves.map((c) => valores.get(c)).find((v) => v && v.trim()) ?? null;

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
