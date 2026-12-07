/** Muestras de filas descartadas que se conservan por intento. */
export const MAX_MUESTRAS_DESCARTADAS = 100;

/** Largo de la columna `muestra_original`. */
const LARGO_MAXIMO_MUESTRA = 4096;

/** Proporción de filas descartadas a partir de la cual una carga merece revisión. */
const PROPORCION_DESCARTE_EXCESIVO = 0.25;

export const descarteExcesivo = (procesadas: number, descartadas: number) =>
  descartadas > (procesadas + descartadas) * PROPORCION_DESCARTE_EXCESIVO;

export const recortarMuestra = (muestra: string) =>
  muestra.slice(0, LARGO_MAXIMO_MUESTRA);
