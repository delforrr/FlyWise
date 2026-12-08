/**
 * Aviso de que un commit cambió lo que leen los públicos. Los escritores son
 * funciones sueltas (sin inyección), así que avisan por aquí y la caché se suscribe.
 * Sin suscriptores (pruebas, procesos sin caché) avisar no hace nada.
 */
export type DominioCache = 'metricas' | 'catalogo' | 'indicadores';

type Oyente = (dominio: DominioCache) => Promise<void>;

const oyentes = new Set<Oyente>();

export function alCambiar(oyente: Oyente): () => void {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}

/**
 * Llamar DESPUÉS del commit y esperarlo: la lectura siguiente a la respuesta de
 * una escritura ya debe ver la generación nueva. Un oyente que falla no puede
 * romper la escritura ya confirmada; el TTL acota la ventana de datos viejos.
 */
export async function avisarCambio(dominio: DominioCache): Promise<void> {
  await Promise.allSettled([...oyentes].map((oyente) => oyente(dominio)));
}
