/** Parte una lista ya cargada en tramos consecutivos de a lo sumo `tamano`. */
export function enLotes<T>(elementos: readonly T[], tamano: number): T[][] {
  return Array.from(
    { length: Math.ceil(elementos.length / tamano) },
    (_, indice) => elementos.slice(indice * tamano, (indice + 1) * tamano),
  );
}
