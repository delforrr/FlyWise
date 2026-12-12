/**
 * Wikidata (CC0): ciudad servida por los aeropuertos (P931) y datos prácticos de su país.
 * Una sola consulta SPARQL agrupada por ciudad: sin agrupar, las combinaciones de idiomas,
 * husos y enchufes multiplican las filas (en EE. UU. la respuesta pasaba de 800 KB).
 */
import type { Idioma } from './wikivoyage.js';

export interface DatosPracticos {
  monedas: { nombre: string; codigo: string | null }[];
  idiomas: string[];
  /** Husos de la ciudad o, si no los declara, los de su país. */
  husos: string[];
  enchufes: string[];
  prefijo: string | null;
}

export interface CiudadWikidata {
  id: string;
  nombre: string;
  iatas: string[];
  coordenadas: { lat: number; lon: number } | null;
  /** Archivo de Commons para la portada: el banner de Wikivoyage (P948) o la imagen (P18). */
  archivoPortada: string | null;
  /**
   * Foto de la ciudad (P18) para las tarjetas: el banner mide 7:1 y se vería borroso
   * recortado en una tarjeta. Entre varias, la primera foto de mapa de bits que no sea GIF.
   */
  archivoFoto: string | null;
  articulos: Record<Idioma, string | null>;
  /** ISO 3166-1 alfa-3 del país (GDACS filtra por este código). */
  iso3: string | null;
  datos: DatosPracticos;
}

const IATA = /^[A-Z0-9]{3}$/;
const SEPARADOR = '|';

/** Consulta SPARQL; solo admite códigos IATA válidos, que son lo único que se interpola. */
export function consultaCiudades(iatas: string[]): string {
  const valores = iatas
    .filter((c) => IATA.test(c))
    .map((c) => `"${c}"`)
    .join(' ');
  return `SELECT ?ciudad ?nombre ?iso3 ?prefijo
  (GROUP_CONCAT(DISTINCT ?iata; separator="|") AS ?iatas)
  (SAMPLE(?coordenadas) AS ?coordenada) (SAMPLE(?banner) AS ?portada)
  (GROUP_CONCAT(DISTINCT STR(?imagen); separator="|") AS ?fotos)
  (SAMPLE(?guiaEs) AS ?articuloEs) (SAMPLE(?guiaEn) AS ?articuloEn)
  (GROUP_CONCAT(DISTINCT ?husoNombre; separator="|") AS ?husos)
  (GROUP_CONCAT(DISTINCT ?husoPaisNombre; separator="|") AS ?husosPais)
  (GROUP_CONCAT(DISTINCT CONCAT(?monedaNombre, "~", COALESCE(?codigoMoneda, "")); separator="|") AS ?monedas)
  (GROUP_CONCAT(DISTINCT ?idiomaNombre; separator="|") AS ?idiomas)
  (GROUP_CONCAT(DISTINCT ?enchufeNombre; separator="|") AS ?enchufes)
WHERE {
  VALUES ?iata { ${valores} }
  ?aeropuerto wdt:P238 ?iata; wdt:P931 ?ciudad.
  OPTIONAL { ?ciudad wdt:P625 ?coordenadas }
  OPTIONAL { ?ciudad wdt:P948 ?banner }
  OPTIONAL { ?ciudad wdt:P18 ?imagen }
  OPTIONAL { ?ciudad wdt:P421 ?huso }
  OPTIONAL { ?guiaEs schema:about ?ciudad; schema:isPartOf <https://es.wikivoyage.org/> }
  OPTIONAL { ?guiaEn schema:about ?ciudad; schema:isPartOf <https://en.wikivoyage.org/> }
  OPTIONAL { ?ciudad wdt:P17 ?pais.
    OPTIONAL { ?pais wdt:P298 ?iso3 }
    OPTIONAL { ?pais wdt:P474 ?prefijo }
    OPTIONAL { ?pais wdt:P421 ?husoPais }
    OPTIONAL { ?pais wdt:P38 ?moneda. OPTIONAL { ?moneda wdt:P498 ?codigoMoneda } }
    OPTIONAL { ?pais wdt:P37 ?idioma }
    OPTIONAL { ?pais wdt:P2853 ?enchufe } }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "es,en".
    ?ciudad rdfs:label ?nombre. ?huso rdfs:label ?husoNombre. ?husoPais rdfs:label ?husoPaisNombre.
    ?moneda rdfs:label ?monedaNombre. ?idioma rdfs:label ?idiomaNombre. ?enchufe rdfs:label ?enchufeNombre. }
}
GROUP BY ?ciudad ?nombre ?iso3 ?prefijo`;
}

export const urlConsultaCiudades = (iatas: string[]) =>
  `https://query.wikidata.org/sparql?${new URLSearchParams({ query: consultaCiudades(iatas), format: 'json' }).toString()}`;

type Fila = Record<string, { value?: string } | undefined>;

const valor = (fila: Fila, campo: string) => fila[campo]?.value?.trim() || null;
const lista = (fila: Fila, campo: string) =>
  (valor(fila, campo) ?? '')
    .split(SEPARADOR)
    .map((v) => v.trim())
    .filter(Boolean);

/** `Point(lon lat)` de Wikidata a coordenadas, o null si no es válido. */
export function leerPunto(texto: string | null) {
  const [, lon, lat] =
    /^Point\(\s*(-?[\d.]+)\s+(-?[\d.]+)\s*\)$/.exec(texto ?? '') ?? [];
  const punto = { lat: Number(lat), lon: Number(lon) };
  return lat && Math.abs(punto.lat) <= 90 && Math.abs(punto.lon) <= 180
    ? punto
    : null;
}

/** Último tramo de una URL (de Commons o Wikivoyage) decodificado y con espacios. */
function ultimoTramo(url: string | null, prefijo: RegExp) {
  if (!url || !prefijo.test(url)) return null;
  try {
    return decodeURIComponent(url.replace(prefijo, '')).replaceAll('_', ' ');
  } catch {
    return null;
  }
}

const COMMONS = /^https?:\/\/commons\.wikimedia\.org\/wiki\/Special:FilePath\//;
const articuloEn = (fila: Fila, idioma: Idioma) =>
  ultimoTramo(
    valor(fila, idioma === 'es' ? 'articuloEs' : 'articuloEn'),
    new RegExp(`^https://${idioma}\\.wikivoyage\\.org/wiki/`),
  );

function monedas(fila: Fila) {
  return lista(fila, 'monedas').map((texto) => {
    const [nombre, codigo] = texto.split('~');
    return { nombre: nombre.trim(), codigo: codigo?.trim() || null };
  });
}

const FOTO = /\.(jpe?g|png|webp|tiff?)$/i;

/** Archivos de Commons de una lista de URLs, con las fotos (no GIF ni SVG) primero. */
function fotos(fila: Fila) {
  const archivos = lista(fila, 'fotos')
    .map((url) => ultimoTramo(url, COMMONS))
    .filter((a): a is string => a !== null);
  return [
    ...archivos.filter((a) => FOTO.test(a)),
    ...archivos.filter((a) => !FOTO.test(a)),
  ];
}

function ciudadDesdeFila(fila: Fila): CiudadWikidata | null {
  const id = ultimoTramo(
    valor(fila, 'ciudad'),
    /^https?:\/\/www\.wikidata\.org\/entity\//,
  );
  const nombre = valor(fila, 'nombre');
  if (!id || !nombre) return null;
  const husos = lista(fila, 'husos');
  const [primeraFoto] = fotos(fila);
  return {
    id,
    nombre,
    iatas: lista(fila, 'iatas'),
    coordenadas: leerPunto(valor(fila, 'coordenada')),
    archivoPortada:
      ultimoTramo(valor(fila, 'portada'), COMMONS) ?? primeraFoto ?? null,
    archivoFoto: primeraFoto && FOTO.test(primeraFoto) ? primeraFoto : null,
    articulos: { es: articuloEn(fila, 'es'), en: articuloEn(fila, 'en') },
    iso3: valor(fila, 'iso3'),
    datos: {
      monedas: monedas(fila),
      idiomas: lista(fila, 'idiomas'),
      husos: husos.length ? husos : lista(fila, 'husosPais'),
      enchufes: lista(fila, 'enchufes'),
      prefijo: valor(fila, 'prefijo'),
    },
  };
}

/** Comparación de nombres sin mayúsculas, tildes ni aclaraciones entre paréntesis. */
export function nombreComparable(nombre: string) {
  return nombre
    .replace(/\s*\(.*\)\s*$/, '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

/**
 * La ciudad de los aeropuertos pedidos entre las que devuelve Wikidata: la que sirve a más
 * de ellos; a igualdad, la que sirve al aeropuerto principal, luego la que se llama como en
 * el catálogo y luego la que tiene guía. El nombre de Wikidata viene en español y el del
 * catálogo suele estar en inglés («Frankfurt am Main» y «Fráncfort del Meno» no coinciden):
 * sin el principal, FRA y HHN empataban y podía ganar Renania-Palatinado (la de HHN).
 * Un aeropuerto puede servir a su municipio, a su área metropolitana o (por error) a sí mismo.
 */
export function elegirCiudad(
  respuesta: unknown,
  nombreCatalogo: string,
  iataPrincipal?: string,
): CiudadWikidata | null {
  const filas =
    (respuesta as { results?: { bindings?: Fila[] } })?.results?.bindings ?? [];
  const buscado = nombreComparable(nombreCatalogo);
  const puntaje = (c: CiudadWikidata) =>
    c.iatas.length * 100 +
    (iataPrincipal && c.iatas.includes(iataPrincipal) ? 50 : 0) +
    (nombreComparable(c.nombre) === buscado ? 10 : 0) +
    (c.articulos.es || c.articulos.en ? 1 : 0);
  return (
    filas
      .map(ciudadDesdeFila)
      .filter((c): c is CiudadWikidata => c !== null)
      .sort((a, b) => puntaje(b) - puntaje(a))[0] ?? null
  );
}

const ENTIDAD = /^Q\d+$/;

/** `wd:Q1 wd:Q2` para un `VALUES`; solo pasan identificadores `Q<número>` validados. */
const valoresEntidades = (ids: string[]) =>
  ids
    .filter((id) => ENTIDAD.test(id))
    .map((id) => `wd:${id}`)
    .join(' ');
const urlSparql = (consulta: string) =>
  `https://query.wikidata.org/sparql?${new URLSearchParams({ query: consulta, format: 'json' }).toString()}`;

/** Foto (P18) de varias entidades, como las atracciones de la guía. */
export function urlImagenesEntidades(ids: string[]) {
  return urlSparql(`SELECT ?item (SAMPLE(?imagen) AS ?foto) WHERE {
  VALUES ?item { ${valoresEntidades(ids)} }
  ?item wdt:P18 ?imagen.
}
GROUP BY ?item`);
}

/**
 * Cantidad de artículos sobre cada entidad en Wikipedias y proyectos hermanos
 * (sitelinks): la medida de popularidad del itinerario.
 */
export function urlSitelinksEntidades(ids: string[]) {
  return urlSparql(`SELECT ?item ?enlaces WHERE {
  VALUES ?item { ${valoresEntidades(ids)} }
  ?item wikibase:sitelinks ?enlaces.
}`);
}

const ENTIDAD_URL = /^https?:\/\/www\.wikidata\.org\/entity\//;

/** Archivo de Commons por entidad (`Q123` → `Foto.jpg`), solo de las que tienen foto. */
export function interpretarImagenesEntidades(
  respuesta: unknown,
): Record<string, string> {
  const filas =
    (respuesta as { results?: { bindings?: Fila[] } })?.results?.bindings ?? [];
  const archivos: Record<string, string> = {};
  for (const fila of filas) {
    const id = ultimoTramo(valor(fila, 'item'), ENTIDAD_URL);
    const archivo = ultimoTramo(valor(fila, 'foto'), COMMONS);
    if (id && archivo && FOTO.test(archivo)) archivos[id] = archivo;
  }
  return archivos;
}

/** Sitelinks por entidad (`Q123` → 87); las que no aparecen no tienen artículos. */
export function interpretarSitelinks(
  respuesta: unknown,
): Record<string, number> {
  const filas =
    (respuesta as { results?: { bindings?: Fila[] } })?.results?.bindings ?? [];
  const enlaces: Record<string, number> = {};
  for (const fila of filas) {
    const id = ultimoTramo(valor(fila, 'item'), ENTIDAD_URL);
    const cantidad = Number(valor(fila, 'enlaces'));
    if (id && Number.isInteger(cantidad) && cantidad >= 0)
      enlaces[id] = cantidad;
  }
  return enlaces;
}
