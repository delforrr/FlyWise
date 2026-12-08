import { consulta, LIMITE_PAGINA, type BackendRequest } from '~/shared/services/http';
import type { CargaFuente, EstadoFuente } from '~/shared/types/fuente';
import type { Pagina } from '~/shared/types/paginacion';
import type { FiltrosEurocontrol, Fuente, Indicador, Instantanea, ProductoEurocontrol, SinCorrespondencia } from '../types/eurocontrol';

const BASE = '/administracion/indicadores/eurocontrol';

export type CambiosFuente = Pick<Fuente, 'nombre' | 'expresionCron' | 'zonaHoraria' | 'pausado'>;
const PRODUCTOS: ProductoEurocontrol[] = ['network', 'stakeholder'];

/** Indicadores publicados por EUROCONTROL, sus instantáneas y la programación de cargas. */
export function createEurocontrolService(request: BackendRequest) {
  return {
    indicadores(filtros: FiltrosEurocontrol, pagina: number, signal?: AbortSignal) {
      return request<Pagina<Indicador>>(BASE, {
        query: consulta({ ...filtros, pagina, limite: LIMITE_PAGINA }),
        signal,
      });
    },
    fuentes: () => request<Fuente[]>(`${BASE}/fuentes`),
    instantaneas: (producto: ProductoEurocontrol, pagina: number, signal?: AbortSignal) =>
      request<Pagina<Instantanea>>(`${BASE}/instantaneas`, { query: { producto, pagina, limite: LIMITE_PAGINA }, signal }),
    /** Edita la programación de un producto; admite cambios parciales, como solo la pausa. */
    guardarFuente: (producto: ProductoEurocontrol, cambios: Partial<CambiosFuente>) =>
      request<Fuente>(`${BASE}/fuentes/${producto}`, { method: 'PATCH', body: cambios }),
    estado: (signal?: AbortSignal) => request<EstadoFuente>(`${BASE}/estado`, { signal }),
    ejecuciones: (signal?: AbortSignal) => request<CargaFuente[]>(`${BASE}/ejecuciones`, { signal }),
    sinCorrespondencia: () => request<SinCorrespondencia[]>(`${BASE}/sin-correspondencia`),
    /** Sin producto, encola los dos. */
    importar: (producto?: ProductoEurocontrol) =>
      Promise.all((producto ? [producto] : PRODUCTOS).map(elegido =>
        request<{ ejecucionId: string }>(`${BASE}/fuentes/${elegido}/ejecutar`, { method: 'POST' }))),
    reintentar: (ejecucionId: string) =>
      request<{ ejecucionId: string }>(`${BASE}/ejecuciones/${ejecucionId}/reintentar`, { method: 'POST' }),
  };
}
