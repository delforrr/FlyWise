import type { BackendRequest, Pagina } from '~/shared/services/http';
import type { FiltrosEurocontrol, Fuente, Indicador, Instantanea, ProductoEurocontrol } from '../types/eurocontrol';

const BASE = '/administracion/indicadores/eurocontrol';
export const LIMITE_EUROCONTROL = 20;

export type AccionFuente = 'importar' | 'pausar' | 'reintentar';

/** Indicadores publicados por EUROCONTROL, sus instantáneas y la programación de cargas. */
export function createEurocontrolService(request: BackendRequest) {
  return {
    indicadores(filtros: FiltrosEurocontrol, pagina: number) {
      return request<Pagina<Indicador>>(BASE, {
        query: {
          producto: filtros.producto,
          ambito: filtros.ambito || undefined,
          granularidad: filtros.granularidad || undefined,
          mes: filtros.mes || undefined,
          entidad: filtros.entidad || undefined,
          instantaneaId: filtros.instantaneaId || undefined,
          pagina,
          limite: LIMITE_EUROCONTROL,
        },
      });
    },
    fuentes: () => request<Fuente[]>(`${BASE}/fuentes`),
    instantaneas: (producto: ProductoEurocontrol, pagina: number) =>
      request<Pagina<Instantanea>>(`${BASE}/instantaneas`, { query: { producto, pagina, limite: LIMITE_EUROCONTROL } }),
    /** Importar o reintentar encolan una ejecución; pausar alterna la programación mensual. */
    accion(fuente: Fuente, accion: AccionFuente) {
      if (accion === 'pausar')
        return request<unknown>(`${BASE}/fuentes/${fuente.producto}`, { method: 'PATCH', body: { pausado: !fuente.pausado } });
      const ruta = accion === 'reintentar'
        ? `ejecuciones/${fuente.ultimaEjecucion?.id}/reintentar`
        : `fuentes/${fuente.producto}/ejecutar`;
      return request<unknown>(`${BASE}/${ruta}`, { method: 'POST' });
    },
  };
}
