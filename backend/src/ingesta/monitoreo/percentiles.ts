export interface ResumenLatencia {
  muestras: number;
  p50: number;
  p95: number;
  max: number;
}

/** Percentil por rango más cercano sobre muestras ya ordenadas (ascendente). */
export function percentil(ordenadas: readonly number[], p: number): number {
  if (!ordenadas.length) return 0;
  const rango = Math.ceil((p / 100) * ordenadas.length);
  return ordenadas[Math.min(ordenadas.length, Math.max(1, rango)) - 1];
}

export function resumirLatencias(muestras: readonly number[]): ResumenLatencia {
  const ordenadas = muestras
    .filter((ms) => Number.isFinite(ms))
    .toSorted((a, b) => a - b);
  return {
    muestras: ordenadas.length,
    p50: percentil(ordenadas, 50),
    p95: percentil(ordenadas, 95),
    max: ordenadas.at(-1) ?? 0,
  };
}
