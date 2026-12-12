import { consulta, LIMITE_PAGINA, type BackendRequest } from './http';
import type { Pagina } from '../types/paginacion';
import type { FiltrosTramos, TramoFuente } from '../types/tramos';

/** `AAAA-MM` con mes, `AAAA` sin él; vacío si falta el año. */
export const periodoDeFiltros = ({ anio, mes }: Pick<FiltrosTramos, 'anio' | 'mes'>) =>
  anio ? (mes ? `${anio}-${mes}` : anio) : '';

/** Tramos con métricas de una fuente (`GET <base>/puntualidad`). */
export function createTramosService(request: BackendRequest, base: string) {
  return {
    listar: (filtros: FiltrosTramos, pagina: number, signal?: AbortSignal) =>
      request<Pagina<TramoFuente>>(`${base}/puntualidad`, {
        query: consulta({
          periodo: periodoDeFiltros(filtros),
          origenId: filtros.origenId ?? '',
          destinoId: filtros.destinoId ?? '',
          aerolineaId: filtros.aerolineaId ?? '',
          pagina,
          limite: LIMITE_PAGINA,
        }),
        signal,
      }),
  };
}
