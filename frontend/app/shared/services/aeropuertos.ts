import type { BackendRequest } from './http';

export interface AeropuertoVinculable {
  id: string;
  nombre: string;
  iata: string | null;
  icao: string | null;
}

/** Cantidad de opciones que ofrece un selector de aeropuertos; se refina escribiendo. */
const LIMITE_OPCIONES = 20;
/** Desde esta longitud se busca por código o nombre; antes se ofrece el catálogo. */
export const MINIMO_BUSQUEDA = 2;

/** Aeropuertos del catálogo para vincular códigos de fuentes externas. */
export function buscarAeropuertosVinculables(request: BackendRequest, termino: string, signal?: AbortSignal) {
  const q = termino.trim();
  return q.length >= MINIMO_BUSQUEDA
    ? request<AeropuertoVinculable[]>('/aeropuertos/buscar', { query: { q, limit: LIMITE_OPCIONES }, signal })
    : request<AeropuertoVinculable[]>('/aeropuertos/catalogo', { query: { limit: LIMITE_OPCIONES }, signal });
}

/** Etiqueta de un aeropuerto en un selector: código (IATA, si no OACI) y nombre. */
export const etiquetaAeropuerto = (aeropuerto: AeropuertoVinculable) =>
  `${aeropuerto.iata ?? aeropuerto.icao ?? 'Sin código'} · ${aeropuerto.nombre}`;
