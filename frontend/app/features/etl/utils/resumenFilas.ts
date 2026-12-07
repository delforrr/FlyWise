import { formatearCantidad } from '~/shared/utils/formato';

/** «48.085 cargadas · 38.407 excluidas · 0 con errores»; las excluidas no son errores. */
export function resumenFilas(cargadas = 0, descartadas = 0, excluidas = 0) {
  return [
    `${formatearCantidad(cargadas)} cargadas`,
    ...(excluidas ? [`${formatearCantidad(excluidas)} excluidas`] : []),
    `${formatearCantidad(descartadas - excluidas)} con errores`,
  ].join(' · ');
}
