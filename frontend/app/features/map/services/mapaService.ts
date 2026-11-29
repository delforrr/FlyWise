import type { BackendRequest, OpcionesSolicitud } from '~/shared/services/http';
import type { PaisRef } from '~/shared/types/pais';
import type { LecturaMapa } from '~/shared/types/route';
import type { ContextoRuta, OpcionesPuntualidad } from '../types/map';

type Consulta = OpcionesSolicitud['query'];

/** Lecturas públicas del mapa: rutas, países y métricas de puntualidad. */
export function createMapaService(request: BackendRequest) {
  return {
    /** Una ruta por conexión según el modo (global, doméstico, países o continentes). */
    rutasGlobales: (query: Consulta) => request<LecturaMapa>('/rutas/globales', { query }),
    /** Rutas desde un origen o entre un par de aeropuertos. */
    explorar: (query: Consulta) => request<LecturaMapa>('/rutas/explorar', { query }),
    paises: () => request<PaisRef[]>('/paises'),
    opcionesPuntualidad: () => request<OpcionesPuntualidad>('/metricas/mapa/opciones'),
    contexto: (query: { origenId: string; destinoId: string; periodo: string }, signal?: AbortSignal) =>
      request<ContextoRuta>('/metricas/mapa/contexto', { query, signal }),
  };
}
