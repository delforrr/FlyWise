import { formatearCantidad } from '~/shared/utils/formato';

/** Filas que una carga descartó por error: las excluidas a propósito no cuentan. */
export const filasConErrores = ({ filasDescartadas, filasExcluidas = 0 }: { filasDescartadas: number; filasExcluidas?: number }) =>
  Math.max(0, filasDescartadas - filasExcluidas);

/** «48.085 cargadas · 38.407 excluidas · 0 con errores»; las excluidas no son errores. */
export function resumenFilas(cargadas = 0, descartadas = 0, excluidas = 0) {
  return [
    `${formatearCantidad(cargadas)} cargadas`,
    ...(excluidas ? [`${formatearCantidad(excluidas)} excluidas`] : []),
    `${formatearCantidad(filasConErrores({ filasDescartadas: descartadas, filasExcluidas: excluidas }))} con errores`,
  ].join(' · ');
}
