/** Opción de un selector de referencias del catálogo. */
export interface ReferenciaCatalogo {
  id: string;
  nombre: string;
  iata?: string | null;
  archivadoEn?: string | null;
}

/** Catálogos que se eligen con SelectorCatalogo; los aeropuertos tienen su propio selector. */
export type RecursoReferencia = 'aerolineas' | 'paises';
