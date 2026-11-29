/** Continentes que el backend asigna a cada país (`GET /paises`). */
export type Continente = 'AF' | 'AN' | 'AS' | 'EU' | 'NA' | 'OC' | 'SA';

/** País del catálogo público (`GET /paises`). */
export interface PaisRef {
  id: string;
  nombre: string;
  codigoIso: string | null;
  continent: Continente | null;
}
