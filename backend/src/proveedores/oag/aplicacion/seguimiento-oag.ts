import type { InformeTramoOag } from './alcance-oag.js';
import type { ProgresoTramosOag } from './progreso-tramos-oag.js';

/** Lo que resta de una carga en curso, en llamadas a OAG y en tiempo. */
export type EstimacionOag = {
  /** Páginas que faltan leer, con los tramos pendientes estimados por el promedio. */
  paginasRestantes: number;
  /** Llamadas que se harán: las páginas restantes, salvo que la cuota corte antes. */
  llamadas: number;
  /** La cuota del mes no alcanza para terminar: el resto quedará sin cuota. */
  cortaPorCuota: boolean;
  /** Milisegundos hasta terminar al ritmo mínimo entre peticiones. */
  etaMs: number;
};

export type AerolineaCargaOag = {
  codigo: string;
  filas: number;
  descartadas: number;
};

/** El progreso que informa el trabajo de BullMQ, que también puede ser un número. */
export function esProgresoTramos(valor: unknown): valor is ProgresoTramosOag {
  return (
    typeof valor === 'object' &&
    valor !== null &&
    Array.isArray((valor as { tramos?: unknown }).tramos)
  );
}

const leido = ({ estado }: InformeTramoOag) =>
  estado !== 'pendiente' && estado !== 'leyendo';

/** Páginas por tramo de los que OAG ya anunció su total; null sin ninguno. */
function paginasPromedio(tramos: readonly InformeTramoOag[]) {
  const conocidas = tramos
    .map(({ paginasEsperadas }) => paginasEsperadas)
    .filter((paginas): paginas is number => paginas !== null);
  if (!conocidas.length) return null;
  return conocidas.reduce((total, n) => total + n, 0) / conocidas.length;
}

/** Páginas que faltan; null si todavía no hay con qué estimar los tramos pendientes. */
export function paginasRestantesOag(tramos: readonly InformeTramoOag[]) {
  const promedio = paginasPromedio(tramos);
  let restantes = 0;
  for (const tramo of tramos) {
    if (leido(tramo)) continue;
    const esperadas = tramo.paginasEsperadas ?? promedio;
    if (esperadas === null) return null;
    restantes += Math.max(0, Math.ceil(esperadas) - tramo.paginas);
  }
  return restantes;
}

/**
 * Tiempo restante de la carga: cada llamada espera el intervalo mínimo entre peticiones,
 * y nunca se hacen más llamadas que las que quedan en la cuota (null: sin límite).
 */
export function estimarCargaOag(
  progreso: ProgresoTramosOag,
  cuotaRestante: number | null,
  intervaloMs: number,
): EstimacionOag | null {
  const paginasRestantes = paginasRestantesOag(progreso.tramos);
  if (paginasRestantes === null) return null;
  const llamadas =
    cuotaRestante === null
      ? paginasRestantes
      : Math.min(paginasRestantes, cuotaRestante);
  return {
    paginasRestantes,
    llamadas,
    cortaPorCuota: llamadas < paginasRestantes,
    etaMs: llamadas * intervaloMs,
  };
}

/** Filas por aerolínea de toda la carga, de la que más aporta a la que menos. */
export function aerolineasDeCarga(
  tramos: readonly InformeTramoOag[],
): AerolineaCargaOag[] {
  const porCodigo = new Map<string, AerolineaCargaOag>();
  for (const { aerolineas } of tramos)
    for (const [codigo, { filas, descartadas }] of Object.entries(aerolineas)) {
      const total = porCodigo.get(codigo) ?? {
        codigo,
        filas: 0,
        descartadas: 0,
      };
      total.filas += filas;
      total.descartadas += descartadas;
      porCodigo.set(codigo, total);
    }
  return [...porCodigo.values()].sort(
    (a, b) =>
      b.filas + b.descartadas - (a.filas + a.descartadas) ||
      a.codigo.localeCompare(b.codigo),
  );
}
