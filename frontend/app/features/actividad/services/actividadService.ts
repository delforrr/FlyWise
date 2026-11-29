import type { BackendRequest } from '~/shared/services/http';
import type { Configuracion, Ejecucion, Identidad, Muestra, Resultado, Revision } from '../types/actividad';
import type { Periodo } from '~/types/periodo';

const BASE = '/administracion/actividad-anac';
export const LIMITE_ACTIVIDAD = 20;

export interface FiltrosActividad {
  periodo: Periodo;
  aeropuerto: string;
  operador: string;
  clasificacion: string;
  calidad: string;
  movimiento: 'todos' | 'DESPEGUE' | 'ATERRIZAJE';
}

/** Movimientos ANAC publicados, su importación mensual y las correspondencias de aeropuertos. */
export function createActividadService(request: BackendRequest) {
  return {
    /** Movimientos del mes o, con `conectividad`, salidas agrupadas por ruta. */
    consultar(filtros: FiltrosActividad, conectividad: boolean, pagina: number) {
      return request<Resultado>(`${BASE}${conectividad ? '/conectividad' : ''}`, {
        query: {
          periodo: filtros.periodo,
          aeropuerto: filtros.aeropuerto || undefined,
          operador: filtros.operador || undefined,
          clasificacion: filtros.clasificacion || undefined,
          calidad: filtros.calidad || undefined,
          movimiento: filtros.movimiento === 'todos' ? undefined : filtros.movimiento,
          pagina,
          limite: LIMITE_ACTIVIDAD,
        },
      });
    },
    revisiones: (periodo: Periodo) => request<Revision[]>(`${BASE}/revisiones`, { query: { periodo } }),
    ejecuciones: () => request<Ejecucion[]>(`${BASE}/ejecuciones`),
    correspondencias: (periodo: Periodo, pagina: number) =>
      request<Identidad[]>(`${BASE}/correspondencias`, { query: { periodo, pagina, limite: LIMITE_ACTIVIDAD } }),
    vincular: (codigo: string, aeropuertoId: string | undefined) =>
      request<unknown>(`${BASE}/correspondencias`, { method: 'PATCH', body: { codigo, aeropuertoId } }),
    configuracion: () => request<Configuracion>(`${BASE}/configuracion`),
    guardarConfiguracion: (configuracion: Configuracion) =>
      request<Configuracion>(`${BASE}/configuracion`, { method: 'PATCH', body: configuracion }),
    importar: (periodo: Periodo) => request<unknown>(`${BASE}/ejecutar`, { method: 'POST', body: { periodo } }),
    reintentar: (ejecucionId: string) => request<unknown>(`${BASE}/ejecuciones/${ejecucionId}/reintentar`, { method: 'POST' }),
    muestras: (ejecucionId: string, intento: number) =>
      request<Muestra[]>(`${BASE}/ejecuciones/${ejecucionId}/muestras`, { query: { intento } }),
  };
}
