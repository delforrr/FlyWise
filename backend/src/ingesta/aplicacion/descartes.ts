/** Muestras de filas descartadas que se conservan por intento. */
export const MAX_MUESTRAS_DESCARTADAS = 100;

/** Largo de la columna `muestra_original`. */
const LARGO_MAXIMO_MUESTRA = 4096;

/** Proporción de filas descartadas a partir de la cual una carga merece revisión. */
const PROPORCION_DESCARTE_EXCESIVO = 0.25;

export const descarteExcesivo = (procesadas: number, descartadas: number) =>
  descartadas > (procesadas + descartadas) * PROPORCION_DESCARTE_EXCESIVO;

/**
 * Porcentaje de filas analizadas que se cargaron (RF-06.1), con un decimal.
 * Las excluidas a propósito no entran: no son ni éxito ni error. Sin filas analizadas, null.
 */
export function tasaExito(procesadas: number, conError: number): number | null {
  const analizadas = procesadas + Math.max(0, conError);
  return analizadas ? Math.round((1000 * procesadas) / analizadas) / 10 : null;
}

export const recortarMuestra = (muestra: string) =>
  muestra.slice(0, LARGO_MAXIMO_MUESTRA);
