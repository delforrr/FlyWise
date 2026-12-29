/**
 * Qué rutas son las más populares y en qué proporción por región. Es la única fuente
 * del orden: la usan los tops del mapa y la carga mensual de OAG.
 */
import { countryContinent, type Continent } from './continentes.js';

/** Los continentes del catálogo, con América del Norte y del Sur juntas. */
export const REGIONES = [
  'AMERICA',
  'EUROPA',
  'ASIA',
  'AFRICA',
  'OCEANIA',
] as const;
export type Region = (typeof REGIONES)[number];
export type Grupo = Region | 'INTERCONTINENTAL';

const REGION_DE: Partial<Record<Continent, Region>> = {
  NA: 'AMERICA',
  SA: 'AMERICA',
  EU: 'EUROPA',
  AS: 'ASIA',
  AF: 'AFRICA',
  OC: 'OCEANIA',
};

/** Región de un país; la Antártida y los países desconocidos no tienen. */
export function regionDe(codigoIso: string | null) {
  const continente = countryContinent(codigoIso);
  return (continente && REGION_DE[continente]) ?? null;
}

/**
 * Porcentaje de cada grupo: 20 para rutas entre regiones y el resto repartido según el
 * tráfico (América 30, Europa 25, Asia 20, África 15, Oceanía 10).
 */
export const CUOTAS_RUTAS: Record<Grupo, number> = {
  INTERCONTINENTAL: 20,
  AMERICA: 24,
  EUROPA: 20,
  ASIA: 16,
  AFRICA: 12,
  OCEANIA: 8,
};

export interface AeropuertoPopular {
  id: string;
  /** IATA, ICAO o nombre: identifica y desempata. */
  codigo: string;
  /** null si no tiene o lo comparte con otro aeropuerto activo. */
  iata: string | null;
  paisId: string | null;
  codigoIso: string | null;
  /** Rutas visibles que salen o llegan. */
  conexiones: number;
}

/** Dos aeropuertos unidos por al menos una ruta visible; `a` es el de menor código. */
export interface ParPopular {
  a: AeropuertoPopular;
  b: AeropuertoPopular;
  /** Aerolíneas que lo operan (sin códigos compartidos), en el sentido con más. */
  aerolineas: number;
  /** Existe la ruta a → b. */
  ida: boolean;
  /** Existe la ruta b → a. */
  vuelta: boolean;
}

export type TramoDirigido = { origenId: string; destinoId: string };

export const claveDirigida = ({ origenId, destinoId }: TramoDirigido) =>
  `${origenId}/${destinoId}`;

/** Los sentidos del par que tienen ruta: primero a → b. */
export function sentidosDe({ a, b, ida, vuelta }: ParPopular): TramoDirigido[] {
  return [
    ...(ida ? [{ origenId: a.id, destinoId: b.id }] : []),
    ...(vuelta ? [{ origenId: b.id, destinoId: a.id }] : []),
  ];
}

/** El BTS cuenta como domésticos también los vuelos con estos territorios. */
const PAISES_BTS = new Set(['US', 'PR', 'VI', 'GU', 'MP', 'AS']);

/** Vuelo doméstico de EE. UU.: sus datos llegan por BTS, sin costo. */
const cubiertoPorBts = ({ a, b }: ParPopular) =>
  PAISES_BTS.has(a.codigoIso ?? '') && PAISES_BTS.has(b.codigoIso ?? '');

/** Ruta desde, hacia o dentro de Brasil: ANAC Brasil publica el mes completo, sin costo. */
const cubiertoPorAnacBrasil = ({ a, b }: ParPopular) =>
  a.codigoIso === 'BR' || b.codigoIso === 'BR';

/** Una fuente gratuita publica todos sus vuelos: no hace falta muestrearla. */
export const cubiertoPorFuenteCompleta = (par: ParPopular) =>
  cubiertoPorBts(par) || cubiertoPorAnacBrasil(par);

/** Más aerolíneas primero; luego, aeropuertos más conectados. */
export function compararPopularidad(x: ParPopular, y: ParPopular) {
  return (
    y.aerolineas - x.aerolineas ||
    y.a.conexiones + y.b.conexiones - (x.a.conexiones + x.b.conexiones) ||
    x.a.codigo.localeCompare(y.a.codigo) ||
    x.b.codigo.localeCompare(y.b.codigo)
  );
}

function grupoDe({ a, b }: ParPopular): Grupo | null {
  const origen = regionDe(a.codigoIso);
  const destino = regionDe(b.codigoIso);
  if (!origen || !destino) return null;
  return origen === destino ? origen : 'INTERCONTINENTAL';
}

/**
 * Intercala las listas en proporción a su cuota (Sainte-Laguë): cualquier prefijo del
 * resultado respeta las proporciones mientras queden elementos de cada grupo.
 */
export function intercalarPorCuota<G extends string, T>(
  grupos: ReadonlyMap<G, readonly T[]>,
  cuotas: Record<G, number>,
) {
  const tomados = new Map<G, number>();
  const total = [...grupos.values()].reduce((n, l) => n + l.length, 0);
  const salida: T[] = [];
  while (salida.length < total) {
    const [grupo] = [...grupos]
      .filter(([g, lista]) => (tomados.get(g) ?? 0) < lista.length)
      .map(([g]) => [g, cuotas[g] / (2 * (tomados.get(g) ?? 0) + 1)] as const)
      .reduce((mejor, actual) => (actual[1] > mejor[1] ? actual : mejor));
    const indice = tomados.get(grupo) ?? 0;
    salida.push(grupos.get(grupo)![indice]);
    tomados.set(grupo, indice + 1);
  }
  return salida;
}

/** Alterna los domésticos de EE. UU. con el resto: no pasan de la mitad de América. */
function limitarBts(pares: ParPopular[]) {
  return intercalarPorCuota(
    new Map([
      ['resto', pares.filter((par) => !cubiertoPorBts(par))],
      ['bts', pares.filter(cubiertoPorBts)],
    ]),
    { resto: 1, bts: 1 },
  );
}

/**
 * Todos los pares del más al menos popular, intercalados por grupo; los de países sin
 * región quedan al final.
 */
export function rankingPorRegiones(pares: readonly ParPopular[]) {
  const grupos = new Map<Grupo, ParPopular[]>(
    (Object.keys(CUOTAS_RUTAS) as Grupo[]).map((grupo) => [grupo, []]),
  );
  const sinRegion: ParPopular[] = [];
  for (const par of [...pares].sort(compararPopularidad)) {
    const grupo = grupoDe(par);
    (grupo ? grupos.get(grupo)! : sinRegion).push(par);
  }
  grupos.set('AMERICA', limitarBts(grupos.get('AMERICA')!));
  return [...intercalarPorCuota(grupos, CUOTAS_RUTAS), ...sinRegion];
}
