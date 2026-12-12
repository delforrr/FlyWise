/**
 * Completa una lista con datos de fuentes externas sin que la lista espere de más:
 * pocas consultas a la vez (el servicio SPARQL de Wikidata admite 5 por IP) y un plazo
 * total. Lo que no llega a tiempo sale con el valor por defecto; su consulta sigue en
 * segundo plano y llena la caché para la próxima lectura.
 */
export interface OpcionesResumen<T, R> {
  /** Consultas simultáneas como máximo. */
  limite: number;
  plazoMs: number;
  /** Valor de lo que falla o no llega a tiempo. */
  porDefecto: R;
  completar: (item: T) => Promise<R>;
}

export async function completarConPlazo<T, R>(
  items: T[],
  { limite, plazoMs, porDefecto, completar }: OpcionesResumen<T, R>,
): Promise<R[]> {
  const resultados: R[] = items.map(() => porDefecto);
  let siguiente = 0;
  const trabajador = async () => {
    while (siguiente < items.length) {
      const indice = siguiente++;
      resultados[indice] = await completar(items[indice]).catch(
        () => porDefecto,
      );
    }
  };
  const todos = Promise.all(
    Array.from({ length: Math.min(limite, items.length) }, trabajador),
  );
  let temporizador: NodeJS.Timeout | undefined;
  const plazo = new Promise<void>((resolver) => {
    temporizador = setTimeout(resolver, plazoMs);
  });
  await Promise.race([todos, plazo]);
  clearTimeout(temporizador);
  // Copia: lo que termine después del plazo no cambia la respuesta ya enviada.
  return [...resultados];
}
