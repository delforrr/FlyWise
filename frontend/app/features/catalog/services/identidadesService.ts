import { LIMITE_PAGINA, type BackendRequest } from '~/shared/services/http';
import type { Pagina } from '~/shared/types/paginacion';
import type { PendingIdentity } from '../types/identidades';

const API = '/administracion/fuentes/identidades';
/** El backend devuelve la fila actualizada; la UI solo necesita su clave. */
type Identidad = Pick<PendingIdentity, 'fuente' | 'identificador'>;
const ruta = ({ fuente, identificador }: PendingIdentity) => `${API}/${encodeURIComponent(fuente)}/${encodeURIComponent(identificador)}`;

/** Identidades de fuentes de catálogo pendientes de vincular con un aeropuerto. */
export function createIdentidadesService(request: BackendRequest) {
  return {
    pendientes: (pagina: number, rechazadas: boolean, signal?: AbortSignal) =>
      request<Pagina<PendingIdentity>>(API, { query: { pagina, limite: LIMITE_PAGINA, rechazadas }, signal }),
    vincular: (identidad: PendingIdentity, aeropuertoId: string) =>
      request<Identidad>(ruta(identidad), { method: 'PATCH', body: { aeropuertoId } }),
    marcarRechazo: (identidad: PendingIdentity, rechazado: boolean) =>
      request<Identidad>(`${ruta(identidad)}/rechazo`, { method: 'PATCH', body: { rechazado } }),
    /** Afecta a todas las pendientes de OurAirports/OpenFlights, no a una página. */
    rechazarTodas: () => request<{ rechazadas: number }>(`${API}/rechazar-todo`, { method: 'PATCH' }),
  };
}
