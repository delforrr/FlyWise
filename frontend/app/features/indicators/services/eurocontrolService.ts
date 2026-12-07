import { consulta, LIMITE_PAGINA, type BackendRequest } from '~/shared/services/http';
import type { Pagina } from '~/shared/types/paginacion';
import type { FiltrosEurocontrol, Fuente, Indicador, Instantanea, ProductoEurocontrol } from '../types/eurocontrol';

const BASE = '/administracion/indicadores/eurocontrol';

export type CambiosFuente = Pick<Fuente, 'nombre' | 'expresionCron' | 'zonaHoraria' | 'pausado'>;
export type AccionFuente = 'importar' | 'pausar' | 'reintentar';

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
    /** Edita nombre, programación mensual, zona horaria y pausa de una fuente. */
    guardarFuente: (producto: ProductoEurocontrol, cambios: CambiosFuente) =>
      request<Fuente>(`${BASE}/fuentes/${producto}`, { method: 'PATCH', body: cambios }),
    /** Importar o reintentar encolan una ejecución; pausar alterna la programación mensual. */
    accion(fuente: Fuente, accion: AccionFuente) {
      if (accion === 'pausar')
        return request<Fuente>(`${BASE}/fuentes/${fuente.producto}`, { method: 'PATCH', body: { pausado: !fuente.pausado } });
      const ruta = accion === 'reintentar'
        ? `ejecuciones/${fuente.ultimaEjecucion?.id}/reintentar`
        : `fuentes/${fuente.producto}/ejecutar`;
      return request<{ ejecucionId: string }>(`${BASE}/${ruta}`, { method: 'POST' });
    },
  };
}
