/** Muestras de filas descartadas que se conservan por intento. */
export const MAX_MUESTRAS_DESCARTADAS = 100;

/** Largo de la columna `muestra_original`. */
const LARGO_MAXIMO_MUESTRA = 4096;

export const recortarMuestra = (muestra: string) =>
  muestra.slice(0, LARGO_MAXIMO_MUESTRA);
