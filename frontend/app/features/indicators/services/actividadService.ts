import { consulta, LIMITE_PAGINA, type BackendRequest } from '~/shared/services/http';
import type { CargaFuente, EstadoFuente } from '~/shared/types/fuente';
import type { Pagina } from '~/shared/types/paginacion';
import type { Periodo } from '~/shared/types/periodo';
import type { Configuracion, EstadoVinculo, Identidad, Muestra, Opciones, Resultado } from '../types/actividad';

const BASE = '/administracion/actividad-anac';

export interface FiltrosActividad {
  periodo: Periodo;
  aeropuerto: string;
  operador: string;
  clasificacion: string;
  calidad: string;
  movimiento: 'todos' | 'DESPEGUE' | 'ATERRIZAJE';
}

/** Movimientos ANAC publicados, sus cargas mensuales y las correspondencias de aeropuertos. */
export function createActividadService(request: BackendRequest) {
  return {
    /** Movimientos del mes o, con `conectividad`, salidas agrupadas por ruta. */
    consultar(filtros: FiltrosActividad, conectividad: boolean, pagina: number, signal?: AbortSignal) {
      return request<Resultado>(`${BASE}${conectividad ? '/conectividad' : ''}`, {
        query: consulta({ ...filtros, pagina, limite: LIMITE_PAGINA }),
        signal,
      });
    },
    opciones: (periodo?: Periodo, signal?: AbortSignal) =>
      request<Opciones>(`${BASE}/opciones`, { query: { periodo: periodo || undefined }, signal }),
    estado: (signal?: AbortSignal) => request<EstadoFuente>(`${BASE}/estado`, { signal }),
    ejecuciones: (signal?: AbortSignal) => request<CargaFuente[]>(`${BASE}/ejecuciones`, { signal }),
    correspondencias: (periodo: Periodo, estado: EstadoVinculo, pagina: number, signal?: AbortSignal) =>
      request<Pagina<Identidad>>(`${BASE}/correspondencias`, { query: { periodo, estado, pagina, limite: LIMITE_PAGINA }, signal }),
    rechazarTodo: (periodo: Periodo) =>
      request<{ rechazadas: number }>(`${BASE}/correspondencias/rechazar-todo`, { method: 'PATCH', body: { periodo } }),
    cambiarRechazo: (codigo: string, rechazado: boolean) =>
      request<unknown>(`${BASE}/correspondencias/rechazo`, { method: 'PATCH', body: { codigo, rechazado } }),
    vincular: (codigo: string, aeropuertoId: string) =>
      request<{ codigo: string; aeropuertoId: string }>(`${BASE}/correspondencias`, { method: 'PATCH', body: { codigo, aeropuertoId } }),
    configuracion: () => request<Configuracion>(`${BASE}/configuracion`),
    guardarConfiguracion: (configuracion: Configuracion) =>
      request<Configuracion>(`${BASE}/configuracion`, { method: 'PATCH', body: configuracion }),
    importar: (periodo: Periodo) => request<{ ejecucionId: string }>(`${BASE}/ejecutar`, { method: 'POST', body: { periodo } }),
    reintentar: (ejecucionId: string) => request<{ ejecucionId: string }>(`${BASE}/ejecuciones/${ejecucionId}/reintentar`, { method: 'POST' }),
    muestras: (ejecucionId: string, intento: number, signal?: AbortSignal) =>
      request<Muestra[]>(`${BASE}/ejecuciones/${ejecucionId}/muestras`, { query: { intento }, signal }),
  };
}
