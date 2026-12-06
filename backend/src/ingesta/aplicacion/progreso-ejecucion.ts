/**
 * Avance de una ejecución en porcentaje (un decimal), o null si no se conoce el
 * total: mientras la fuente se lee en streaming `filasTotales` vale 0 hasta el final.
 */
export function progresoEjecucion({
  filasProcesadas,
  filasDescartadas = 0,
  filasTotales,
}: {
  filasProcesadas: number;
  filasDescartadas?: number;
  filasTotales: number;
}): number | null {
  if (filasTotales <= 0) return null;
  const avance = Math.min(
    1,
    (filasProcesadas + filasDescartadas) / filasTotales,
  );
  return Math.round(avance * 1000) / 10;
}
