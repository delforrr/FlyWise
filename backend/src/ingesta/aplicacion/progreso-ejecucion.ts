/**
 * Avance de una ejecución en porcentaje (un decimal), o null si no se conoce el total.
 * El esquema exige `filasTotales >= procesadas + descartadas`: quien lee en streaming
 * sin saber el total guarda las leídas, que no son un 100 % hasta completar.
 */
export function progresoEjecucion({
  estado,
  filasProcesadas,
  filasDescartadas = 0,
  filasTotales,
}: {
  estado: string;
  filasProcesadas: number;
  filasDescartadas?: number;
  filasTotales: number;
}): number | null {
  if (filasTotales <= 0) return null;
  const avance = Math.min(
    1,
    (filasProcesadas + filasDescartadas) / filasTotales,
  );
  if (avance === 1 && estado !== 'completed') return null;
  return Math.round(avance * 1000) / 10;
}
