/**
 * Itinerario sugerido (RF-04.2): las atracciones de la guía con ubicación, ordenadas por
 * popularidad y repartidas en días que agrupan las cercanas. La popularidad es la cantidad
 * de Wikipedias y proyectos que tienen artículo sobre el lugar (sitelinks de Wikidata):
 * es objetiva, gratuita y existe para casi todo lo que la guía enlaza.
 */

export const PARADAS_POR_DIA = 4;
export const DIAS_MINIMOS = 1;
export const DIAS_MAXIMOS = 5;
export const DIAS_POR_DEFECTO = 3;

/** Secciones que aportan paradas: lo que se visita, no dónde comer o comprar. */
const SECCIONES_ITINERARIO = ['ver', 'hacer'] as const;
type SeccionItinerario = (typeof SECCIONES_ITINERARIO)[number];

interface ListadoGuia {
  nombre: string;
  descripcion: string | null;
  url: string | null;
  lat: number | null;
  lon: number | null;
  archivo?: string | null;
  wikidata?: string | null;
}

export interface AtraccionCandidata {
  nombre: string;
  descripcion: string | null;
  url: string | null;
  lat: number;
  lon: number;
  clave: SeccionItinerario;
  archivo: string | null;
  wikidata: string | null;
}

export interface AtraccionRankeada extends AtraccionCandidata {
  /** Sitelinks de su entidad de Wikidata; 0 si el listado no la enlaza. */
  popularidad: number;
}

export interface Parada extends AtraccionRankeada {
  /** Distancia en línea recta desde la parada anterior del día; null en la primera. */
  kmDesdeAnterior: number | null;
}

export interface DiaItinerario {
  dia: number;
  paradas: Parada[];
  /** Suma de los tramos entre paradas, en línea recta. */
  km: number;
}

const comparable = (nombre: string) =>
  nombre
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

/** El listado como candidata, o null si no tiene coordenadas. */
function candidata(
  { lat, lon, ...listado }: ListadoGuia,
  clave: SeccionItinerario,
): AtraccionCandidata | null {
  if (lat === null || lon === null) return null;
  return {
    nombre: listado.nombre,
    descripcion: listado.descripcion,
    url: listado.url,
    lat,
    lon,
    clave,
    archivo: listado.archivo ?? null,
    wikidata: listado.wikidata ?? null,
  };
}

/** Listados de «Ver» y luego «Hacer» con coordenadas, sin repetir nombre ni entidad. */
export function candidatasItinerario(
  secciones: { clave: string; listados: ListadoGuia[] }[],
): AtraccionCandidata[] {
  const vistos = new Set<string>();
  const nueva = (c: AtraccionCandidata) => {
    const claves = [comparable(c.nombre), c.wikidata].filter((k): k is string =>
      Boolean(k),
    );
    if (claves.some((k) => vistos.has(k))) return false;
    claves.forEach((k) => vistos.add(k));
    return true;
  };
  return SECCIONES_ITINERARIO.flatMap((clave) =>
    (secciones.find((s) => s.clave === clave)?.listados ?? [])
      .map((listado) => candidata(listado, clave))
      .filter((c): c is AtraccionCandidata => c !== null && nueva(c)),
  );
}

/**
 * De más a menos popular. A igual popularidad manda el orden de la guía (que ya pone
 * primero lo importante), con «Ver» antes que «Hacer»: el orden de las candidatas.
 */
export function rankearAtracciones(
  candidatas: AtraccionCandidata[],
  sitelinks: Record<string, number>,
): AtraccionRankeada[] {
  return candidatas
    .map((c) => ({
      ...c,
      popularidad: (c.wikidata && sitelinks[c.wikidata]) || 0,
    }))
    .sort((a, b) => b.popularidad - a.popularidad);
}

/** Pendiente más cercana a cualquier parada del grupo; a igual distancia, la más popular. */
function masCercana(
  grupo: number[],
  pendientes: number[],
  distancia: (a: number, b: number) => number,
) {
  const alGrupo = (j: number) => Math.min(...grupo.map((g) => distancia(g, j)));
  return pendientes.reduce((mejor, j) =>
    alGrupo(j) < alGrupo(mejor) ? j : mejor,
  );
}

/** Recorrido del día por vecino más cercano, desde la parada más popular del grupo. */
function recorrido(
  grupo: number[],
  distancia: (a: number, b: number) => number,
) {
  const [inicio, ...resto] = grupo;
  const orden = [inicio];
  while (resto.length) {
    const actual = orden[orden.length - 1];
    const siguiente = masCercana([actual], resto, distancia);
    orden.push(siguiente);
    resto.splice(resto.indexOf(siguiente), 1);
  }
  return orden;
}

/**
 * Reparte las más populares en `dias` días. Cada día arranca con la atracción más popular
 * que queda y suma las más cercanas a su grupo; así un día no cruza la ciudad de punta a
 * punta. Con pocas atracciones se usan menos paradas por día y, si no alcanzan, menos días.
 * `distanciaKm` recibe índices de `rankeadas` (la matriz la calcula PostGIS).
 */
export function armarItinerario(
  rankeadas: AtraccionRankeada[],
  dias: number,
  distanciaKm: (a: number, b: number) => number,
): DiaItinerario[] {
  const elegidas = rankeadas.slice(0, dias * PARADAS_POR_DIA);
  if (!elegidas.length) return [];
  const porDia = Math.min(PARADAS_POR_DIA, Math.ceil(elegidas.length / dias));
  const pendientes = elegidas.map((_, i) => i);
  const resultado: DiaItinerario[] = [];
  while (pendientes.length) {
    const grupo = [pendientes.shift()!];
    while (grupo.length < porDia && pendientes.length) {
      const cercana = masCercana(grupo, pendientes, distanciaKm);
      grupo.push(cercana);
      pendientes.splice(pendientes.indexOf(cercana), 1);
    }
    const paradas = recorrido(grupo, distanciaKm).map((i, posicion, orden) => ({
      ...elegidas[i],
      kmDesdeAnterior: posicion ? distanciaKm(orden[posicion - 1], i) : null,
    }));
    const km = paradas.reduce((suma, p) => suma + (p.kmDesdeAnterior ?? 0), 0);
    resultado.push({ dia: resultado.length + 1, paradas, km });
  }
  return resultado;
}
