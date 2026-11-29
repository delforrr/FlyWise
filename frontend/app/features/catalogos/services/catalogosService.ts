import type { BackendRequest, Pagina } from '~/shared/services/http';
import type { DatosCatalogo, DatosOferta, RecursoCatalogo, ReferenciaCatalogo, RegistroCatalogo } from '../schemas/catalogos';

export interface FiltrosCatalogo {
  busqueda: string;
  estado: string;
  /** Solo rutas: con o sin ofertas comerciales. */
  ofertas?: 'con' | 'sin';
  pagina: number;
  limite: number;
}

/** Recursos que se pueden elegir como referencia en un formulario de catálogo. */
export type RecursoReferencia = RecursoCatalogo | 'paises';

/** Límite de opciones de un selector de referencias; se refina con la búsqueda. */
const LIMITE_REFERENCIAS = 20;

/** Administración de aeropuertos, aerolíneas, rutas y ofertas (`/administracion/*`). */
export function createCatalogosService(request: BackendRequest) {
  const ruta = (recurso: RecursoCatalogo, id?: string) => `/administracion/${recurso}${id ? `/${id}` : ''}`;
  const ofertas = (rutaId: string, ofertaId?: string) => `/administracion/rutas/${rutaId}/ofertas${ofertaId ? `/${ofertaId}` : ''}`;

  return {
    listar(recurso: RecursoCatalogo, filtros: FiltrosCatalogo, signal?: AbortSignal) {
      return request<Pagina<RegistroCatalogo>>(ruta(recurso), { query: { ...filtros }, signal });
    },
    detalle(recurso: RecursoCatalogo, id: string, signal?: AbortSignal) {
      return request<RegistroCatalogo>(ruta(recurso, id), { signal });
    },
    /** Crea sin `id`; con `id` actualiza o, con `protegidoManualmente: false`, devuelve el registro a su fuente. */
    guardar(recurso: RecursoCatalogo, datos: DatosCatalogo | { protegidoManualmente: false }, id?: string) {
      return request<unknown>(ruta(recurso, id), { method: id ? 'PATCH' : 'POST', body: datos });
    },
    archivar(recurso: RecursoCatalogo, id: string) {
      return request<unknown>(ruta(recurso, id), { method: 'DELETE' });
    },
    guardarOferta(rutaId: string, datos: DatosOferta, ofertaId?: string) {
      return request<unknown>(ofertas(rutaId, ofertaId), { method: ofertaId ? 'PATCH' : 'POST', body: datos });
    },
    archivarOferta(rutaId: string, ofertaId: string) {
      return request<unknown>(ofertas(rutaId, ofertaId), { method: 'DELETE' });
    },
    /** Opciones vigentes para un selector; los países son pocos y llegan completos. */
    async referencias(recurso: RecursoReferencia, busqueda: string, signal?: AbortSignal): Promise<ReferenciaCatalogo[]> {
      if (recurso === 'paises') return request<ReferenciaCatalogo[]>('/paises', { signal });
      const pagina = await request<Pagina<ReferenciaCatalogo>>(ruta(recurso), {
        query: { busqueda, limite: LIMITE_REFERENCIAS, estado: 'vigentes' },
        signal,
      });
      return pagina.datos;
    },
  };
}
