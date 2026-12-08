import type { BackendRequest, OpcionesSolicitud } from '~/shared/services/http';
import type { PaisRef } from '~/shared/types/pais';
import type { LecturaMapa } from '~/shared/types/route';
import type { ConexionesEscala, ContextoRuta, OpcionesPuntualidad, TendenciaRuta } from '../types/map';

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
    contexto: (query: { origenId: string; destinoId: string; periodo?: string }, signal?: AbortSignal) =>
      request<ContextoRuta>('/metricas/mapa/contexto', { query, signal }),
    /** Evolución mensual de la puntualidad del par en los últimos doce meses cerrados. */
    tendencia: (query: { origenId: string; destinoId: string }, signal?: AbortSignal) =>
      request<TendenciaRuta>('/metricas/tendencia', { query, signal }),
    /** Alternativas con una escala, ordenadas por OTP-15 combinado. */
    escalas: (query: { origenId: string; destinoId: string; periodo?: string }, signal?: AbortSignal) =>
      request<ConexionesEscala>('/metricas/escalas', { query, signal }),
  };
}
