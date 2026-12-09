import { ErrorFuente, type PedirJson } from './pedir-json.js';
import {
  extraerArchivos,
  extraerIntroduccion,
  extraerListados,
  extraerParrafos,
  seccionesNivel2,
  type ArchivoArticulo,
  type ListadoTuristico,
} from './wikitexto.js';

export type Idioma = 'es' | 'en';
export type ClaveSeccion =
  'ver' | 'hacer' | 'comer' | 'salir' | 'comprar' | 'seguridad';

export interface SeccionGuia {
  clave: ClaveSeccion;
  listados: ListadoTuristico[];
  /** Prosa de la sección, para las que no traen listados (p. ej. Seguridad). */
  parrafos: string[];
}

export interface GuiaDestino {
  fuente: 'Wikivoyage';
  licencia: 'CC BY-SA 4.0';
  idioma: Idioma;
  titulo: string;
  url: string;
  introduccion: string | null;
  secciones: SeccionGuia[];
  /**
   * Imágenes del artículo para la galería; el servicio las resuelve en Commons y no las
   * expone tal cual. Opcional: las guías guardadas en caché antes de existir no lo traen.
   */
  archivos?: ArchivoArticulo[];
}

/** Lo que se sabe del lugar para encontrar su artículo. */
export interface LugarBuscado {
  ciudad: string;
  paisEs: string;
  /** Nombre del país en inglés, para desambiguar en en.wikivoyage; null si no se conoce. */
  paisEn: string | null;
  /** Títulos exactos por idioma (enlaces de Wikidata); evitan adivinar. */
  articulos?: Partial<Record<Idioma, string | null>>;
}

/** Títulos de sección aceptados por idioma, en minúsculas. */
const SECCIONES: Record<ClaveSeccion, string[]> = {
  ver: ['ver', 'see'],
  hacer: ['hacer', 'qué hacer', 'que hacer', 'do'],
  comer: ['comer', 'eat'],
  salir: ['salir', 'beber y salir', 'beber', 'salir de noche', 'drink'],
  comprar: ['comprar', 'buy'],
  seguridad: [
    'seguridad',
    'seguridad y salud',
    'mantente seguro',
    'mantenerse seguro',
    'stay safe',
  ],
};
/** Tope por sección: la página muestra 8 y el resto con «Ver todos». */
export const LISTADOS_POR_SECCION = 40;
/** Candidatas a la galería: varias se descartan en Commons (mapas, SVG, muy chicas). */
const ARCHIVOS_POR_ARTICULO = 16;
const PARRAFOS_POR_SECCION = 4;
/** Errores de la API que significan «no hay artículo», no una falla de la fuente. */
const SIN_ARTICULO = new Set(['missingtitle', 'invalidtitle']);

function urlApi(idioma: Idioma, titulo: string) {
  const url = new URL(`https://${idioma}.wikivoyage.org/w/api.php`);
  url.search = new URLSearchParams({
    action: 'parse',
    page: titulo,
    prop: 'wikitext|properties',
    redirects: '1',
    format: 'json',
    formatversion: '2',
  }).toString();
  return url.toString();
}

export const urlArticulo = (idioma: Idioma, titulo: string) =>
  `https://${idioma}.wikivoyage.org/wiki/${encodeURIComponent(titulo.replaceAll(' ', '_'))}`;

interface RespuestaParse {
  parse?: {
    title: string;
    wikitext: string;
    properties?: Record<string, unknown>;
  };
  error?: { code?: string };
}

function seccionesDe(wikitexto: string): SeccionGuia[] {
  const secciones = seccionesNivel2(wikitexto);
  return (Object.keys(SECCIONES) as ClaveSeccion[]).flatMap((clave) => {
    const titulo = [...secciones.keys()].find((t) =>
      SECCIONES[clave].includes(t),
    );
    if (titulo === undefined) return [];
    const texto = secciones.get(titulo) ?? '';
    const listados = extraerListados(texto, LISTADOS_POR_SECCION);
    const parrafos = listados.length
      ? []
      : extraerParrafos(texto, PARRAFOS_POR_SECCION);
    if (!listados.length && !parrafos.length) return [];
    return [{ clave, listados, parrafos }];
  });
}

/** Secciones cuyas fotos muestran el destino; «Llegar» o «Moverse» traen trenes y planos. */
const SECCIONES_CON_FOTOS: ClaveSeccion[] = [
  'ver',
  'hacer',
  'comer',
  'salir',
  'comprar',
];
/** Planos, mapas y símbolos no son fotos del lugar aunque estén en una sección turística. */
const NO_ES_FOTO =
  /\b(plano|mapa|map|diagrama|diagram|esquema|logo|bandera|flag|escudo|coat of arms)\b/i;

/**
 * Imágenes para la galería: las de la introducción y las de las secciones turísticas,
 * en ese orden, sin planos ni símbolos.
 */
function archivosTuristicos(wikitexto: string): ArchivoArticulo[] {
  const secciones = seccionesNivel2(wikitexto);
  const textos = [
    wikitexto.split(/^==[^=]/m, 1)[0],
    ...SECCIONES_CON_FOTOS.flatMap((clave) =>
      [...secciones.entries()]
        .filter(([titulo]) => SECCIONES[clave].includes(titulo))
        .map(([, texto]) => texto),
    ),
  ];
  return extraerArchivos(textos.join('\n'), ARCHIVOS_POR_ARTICULO * 2)
    .filter(
      ({ archivo, leyenda }) => !NO_ES_FOTO.test(`${archivo} ${leyenda ?? ''}`),
    )
    .slice(0, ARCHIVOS_POR_ARTICULO);
}

/** Contenido del parse, null si la API dice que no hay artículo; otra respuesta es una falla. */
function contenido(idioma: Idioma, respuesta: RespuestaParse | null) {
  const codigo = respuesta?.error?.code;
  if (codigo && SIN_ARTICULO.has(codigo)) return null;
  if (respuesta?.parse) return respuesta.parse;
  throw new ErrorFuente(
    `Respuesta inesperada de ${idioma}.wikivoyage (${codigo ?? 'sin parse'})`,
    true,
    300,
  );
}

/**
 * Artículo de un título, o null si no existe o es una desambiguación. Cualquier otra
 * falla se propaga: no es lo mismo «no hay guía» que «no se pudo consultar».
 */
async function articulo(
  idioma: Idioma,
  titulo: string,
  pedir: PedirJson,
): Promise<GuiaDestino | null> {
  const parse = contenido(
    idioma,
    (await pedir(urlApi(idioma, titulo))) as RespuestaParse | null,
  );
  if (!parse || (parse.properties && 'disambiguation' in parse.properties))
    return null;
  return {
    fuente: 'Wikivoyage',
    licencia: 'CC BY-SA 4.0',
    idioma,
    titulo: parse.title,
    url: urlArticulo(idioma, parse.title),
    introduccion: extraerIntroduccion(parse.wikitext),
    secciones: seccionesDe(parse.wikitext),
    archivos: archivosTuristicos(parse.wikitext),
  };
}

/** Títulos a probar: el enlace de Wikidata si existe; si no, el desambiguado por país y la ciudad sola. */
function candidatos(idioma: Idioma, lugar: LugarBuscado) {
  const conocido = lugar.articulos?.[idioma];
  if (conocido !== undefined) return conocido ? [conocido] : [];
  const pais = idioma === 'es' ? lugar.paisEs : lugar.paisEn;
  return [...(pais ? [`${lugar.ciudad} (${pais})`] : []), lugar.ciudad];
}

const conListados = (guia: GuiaDestino) =>
  guia.secciones.some((s) => s.listados.length);

/**
 * Guía en español y, si no tiene listados, en inglés (rotulada por `idioma`). Si ninguna
 * tiene listados se devuelve la primera encontrada con texto; null si no hay artículo.
 */
export async function buscarGuia(
  lugar: LugarBuscado,
  pedir: PedirJson,
): Promise<GuiaDestino | null> {
  let respaldo: GuiaDestino | null = null;
  for (const idioma of ['es', 'en'] as const)
    for (const titulo of candidatos(idioma, lugar)) {
      const guia = await articulo(idioma, titulo, pedir);
      if (!guia) continue;
      if (conListados(guia)) return guia;
      respaldo ??= guia.introduccion || guia.secciones.length ? guia : null;
      break;
    }
  return respaldo;
}
