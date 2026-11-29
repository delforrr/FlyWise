/** Aerolínea tal como la referencian las lecturas que no son su propio catálogo. */
export interface AerolineaRef {
  id: string;
  nombre: string;
  iata: string | null;
}
