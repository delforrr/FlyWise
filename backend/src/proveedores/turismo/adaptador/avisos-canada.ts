/**
 * Avisos de viaje del Gobierno de Canadá (travel.gc.ca), índice público en JSON
 * con un nivel por país (ISO 3166-1 alfa-2). Licencia de Gobierno Abierto – Canadá.
 */
export const URL_AVISOS_CANADA =
  'https://data.international.gc.ca/travel-voyage/index-alpha-eng.json';

export type NivelAviso = 0 | 1 | 2 | 3;

export interface AvisoViaje {
  fuente: 'Gobierno de Canadá';
  nivel: NivelAviso;
  /** Traducción propia de la escala oficial de cuatro niveles. */
  resumen: string;
  avisosRegionales: boolean;
  publicado: string | null;
  url: string;
}

/** Índice por ISO: el aviso y el nombre del país en inglés (útil para buscar la guía). */
export type IndiceAvisos = Map<string, { aviso: AvisoViaje; paisEn: string }>;

const RESUMENES: Record<NivelAviso, string> = {
  0: 'Tomar precauciones normales',
  1: 'Extremar las precauciones',
  2: 'Evitar los viajes no esenciales',
  3: 'Evitar todo viaje',
};

interface PaisCanada {
  'country-iso'?: string;
  'country-eng'?: string;
  'advisory-state'?: number;
  'has-regional-advisory'?: number;
  'date-published'?: { asp?: string };
  eng?: { 'url-slug'?: string };
}

function esNivel(valor: unknown): valor is NivelAviso {
  return valor === 0 || valor === 1 || valor === 2 || valor === 3;
}

/** Una entrada del índice, o null si le falta el país, el nivel o la página. */
function entrada(pais: PaisCanada) {
  const iso = pais['country-iso'];
  const nivel = pais['advisory-state'];
  const slug = pais.eng?.['url-slug'];
  if (!iso || !esNivel(nivel) || !slug) return null;
  const aviso: AvisoViaje = {
    fuente: 'Gobierno de Canadá',
    nivel,
    resumen: RESUMENES[nivel],
    avisosRegionales: pais['has-regional-advisory'] === 1,
    publicado: pais['date-published']?.asp ?? null,
    url: `https://travel.gc.ca/destinations/${slug}`,
  };
  return [
    iso.toUpperCase(),
    { aviso, paisEn: pais['country-eng'] ?? '' },
  ] as const;
}

/** Traduce el índice; descarta las entradas incompletas en lugar de inventar un nivel. */
export function indexarAvisos(respuesta: unknown): IndiceAvisos {
  const datos =
    (respuesta as { data?: Record<string, PaisCanada> })?.data ?? {};
  return new Map(
    Object.values(datos)
      .map(entrada)
      .filter((e) => e !== null),
  );
}
