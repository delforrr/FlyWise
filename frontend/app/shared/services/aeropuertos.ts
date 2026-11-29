import type { BackendRequest } from './http';
import type { AeropuertoCatalogoApi } from '../types/airport';

/** Cantidad de opciones que ofrece la búsqueda; se refina escribiendo. */
const LIMITE_OPCIONES = 20;
/** Desde esta longitud se busca por código o nombre. */
export const MINIMO_BUSQUEDA = 2;

/** Búsqueda de aeropuertos vigentes y lectura de uno por id. */
export function createAeropuertosService(request: BackendRequest) {
  return {
    /** Por código, nombre o localidad; códigos exactos primero. */
    buscar: (termino: string, signal?: AbortSignal) =>
      request<AeropuertoCatalogoApi[]>('/aeropuertos/buscar', { query: { q: termino.trim(), limit: LIMITE_OPCIONES }, signal }),
    /** Registro administrativo (incluye archivados), p. ej. para mostrar una selección guardada. */
    detalle: (id: string, signal?: AbortSignal) =>
      request<Omit<AeropuertoCatalogoApi, 'cantidadRutas'>>(`/administracion/aeropuertos/${encodeURIComponent(id)}`, { signal }),
  };
}
