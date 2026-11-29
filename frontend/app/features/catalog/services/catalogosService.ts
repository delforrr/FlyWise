import { guardar, type BackendRequest } from '~/shared/services/http';
import type { Pagina } from '~/shared/types/paginacion';
import type { DatosCatalogo, DatosOferta } from '../schemas/catalogos';
import type { OfertaRuta, RecursoCatalogo, RegistroCatalogo } from '../types/catalogo';

export interface FiltrosCatalogo {
  busqueda: string;
  estado: string;
  /** Solo rutas: con o sin ofertas comerciales. */
  ofertas?: 'con' | 'sin';
  pagina: number;
  limite: number;
}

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
      return guardar<RegistroCatalogo>(request, ruta(recurso), id, datos);
    },
    archivar(recurso: RecursoCatalogo, id: string) {
      return request<undefined>(ruta(recurso, id), { method: 'DELETE' });
    },
    guardarOferta(rutaId: string, datos: DatosOferta, ofertaId?: string) {
      return guardar<OfertaRuta>(request, ofertas(rutaId), ofertaId, datos);
    },
    archivarOferta(rutaId: string, ofertaId: string) {
      return request<undefined>(ofertas(rutaId, ofertaId), { method: 'DELETE' });
    },
  };
}
