import type { EstadoTramoOag, InformeTramoOag } from '../types/oag';

type ColorEstado = 'success' | 'info' | 'warning' | 'error' | 'neutral';

const ESTADOS: Record<EstadoTramoOag, { etiqueta: string; color: ColorEstado }> = {
  pendiente: { etiqueta: 'Pendiente', color: 'neutral' },
  leyendo: { etiqueta: 'Leyendo', color: 'info' },
  completo: { etiqueta: 'Completo', color: 'success' },
  parcial: { etiqueta: 'Parcial', color: 'warning' },
  'sin-cuota': { etiqueta: 'Sin cuota', color: 'error' },
  'sin-datos': { etiqueta: 'Sin datos', color: 'neutral' },
  interrumpido: { etiqueta: 'Interrumpido', color: 'error' },
};

export const presentarEstadoTramo = (estado: EstadoTramoOag) => ESTADOS[estado];

/** "12 de 40 páginas" o "12 páginas" si OAG todavía no anunció el total. */
export function textoPaginas({ paginas, paginasEsperadas }: Pick<InformeTramoOag, 'paginas' | 'paginasEsperadas'>) {
  const unidad = (paginasEsperadas ?? paginas) === 1 ? 'página' : 'páginas';
  return paginasEsperadas === null ? `${paginas} ${unidad}` : `${paginas} de ${paginasEsperadas} ${unidad}`;
}

/** "≈ 1 h 5 min", "≈ 3 min" o "< 1 min". */
export function textoDuracion(ms: number) {
  const minutos = Math.round(ms / 60_000);
  if (minutos < 1) return '< 1 min';
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  if (!horas) return `≈ ${resto} min`;
  return resto ? `≈ ${horas} h ${resto} min` : `≈ ${horas} h`;
}

/** Cuántos tramos hay en cada estado, en el orden en que avanza una carga. */
export function resumenEstados(tramos: readonly Pick<InformeTramoOag, 'estado'>[]) {
  return (Object.keys(ESTADOS) as EstadoTramoOag[])
    .map(estado => ({ estado, ...ESTADOS[estado], cantidad: tramos.filter(t => t.estado === estado).length }))
    .filter(({ cantidad }) => cantidad > 0);
}
