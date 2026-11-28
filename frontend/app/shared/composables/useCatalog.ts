import { useBackendRequest } from './useBackendRequest';
import { useFiltroPuntualidad } from '~/features/flight-map/composables/useFiltroPuntualidad';
import { aeropuertosDeRutas, mapRutaMapa } from '~/shared/utils/rutaMapa';
import type { Aeropuerto } from '~/types/airport';
import type { FlightRoute, LecturaMapa } from '~/types/route';

export interface CatalogAirport {
  id: string; nombre: string; ciudad: string | null; nombrePais: string; codigoIsoPais?: string | null;
  iata: string | null; icao: string | null; latitud: number; longitud: number; cantidadRutas: number;
}
interface RouteSearch {
  origenId?: string;
  destinoId?: string;
  clave: string;
  status: 'pending' | 'success' | 'error';
}
export function useRouteSearch() {
  return useState<RouteSearch | null>('catalog_route_search', () => null);
}
export function mapCatalogAirport(a: CatalogAirport): Aeropuerto {
  return { id: a.id, codigoIata: a.iata, iata: a.iata ?? a.icao ?? a.nombre, icao: a.icao ?? undefined,
    nombre: a.nombre, ciudad: a.ciudad ?? a.nombre, pais: a.nombrePais, codigoIsoPais: a.codigoIsoPais ?? null,
    coordenadas: [a.longitud, a.latitud], cantidadConexiones: a.cantidadRutas };
}
/**
 * Aeropuertos conocidos por la sesión: los que llegan con las rutas, la búsqueda o un código.
 * No se descarga el catálogo completo; cada lectura aporta los extremos que muestra.
 */
export function useCatalog() {
  const request = useBackendRequest();
  const { consulta, periodoVigente, recarga } = useFiltroPuntualidad();
  const aeropuertos = useState<Aeropuerto[]>('catalog_airports', () => []);
  const rutas = useState<FlightRoute[]>('catalog_routes', () => []);
  const routeSearch = useRouteSearch();
  const routeRequestId = useState('catalog_route_request', () => 0);
  /** Lectura vigente del mapa entre la vista global y la de selección: solo la última aplica su período. */
  const lecturaVigente = useState('catalog_map_read', () => 0);
  function rememberAirport(airport: Aeropuerto) {
    if (!aeropuertos.value.some(a => a.id === airport.id)) aeropuertos.value.push(airport);
  }
  function rememberAirports(lista: Aeropuerto[]) {
    const conocidos = new Set(aeropuertos.value.map(a => a.id));
    const nuevos = lista.filter(a => !conocidos.has(a.id));
    if (nuevos.length) aeropuertos.value = [...aeropuertos.value, ...nuevos];
  }
  async function findAirportByCode(code: string, signal: AbortSignal) {
    const known = aeropuertos.value.find(a => a.iata === code);
    if (known) return known;
    const row = await request<CatalogAirport>(
      `/aeropuertos/por-codigo/${encodeURIComponent(code)}`,
      { signal },
    );
    const airport = mapCatalogAirport(row);
    if (!signal.aborted) rememberAirport(airport);
    return airport;
  }
  /** Reserva el turno de una lectura del mapa; una lectura posterior de cualquier vista la invalida. */
  const iniciarLectura = () => ++lecturaVigente.value;
  /** Guarda sus aeropuertos y el período que resolvió el backend; null si otra lectura la reemplazó. */
  function aplicarLectura(lectura: LecturaMapa, turno: number) {
    if (turno !== lecturaVigente.value) return null;
    rememberAirports(aeropuertosDeRutas(lectura.rutas));
    periodoVigente.value = lectura.periodo;
    return lectura.rutas.map(mapRutaMapa);
  }
  async function loadRoutes(origenId?: string, destinoId?: string) {
    const filtro = consulta.value;
    const clave = [origenId, destinoId, filtro.periodo, filtro.aerolineaId, recarga.value].join('/');
    const current = routeSearch.value;
    if (current?.clave === clave && current.status !== 'error') return;
    // Si solo cambia el filtro de puntualidad, el par sigue a la vista hasta la respuesta.
    const mismoPar = current?.origenId === origenId && current?.destinoId === destinoId && current.status === 'success';
    routeSearch.value = { origenId, destinoId, clave, status: mismoPar ? 'success' : 'pending' };
    if (!mismoPar) rutas.value = [];
    const id = ++routeRequestId.value;
    const turno = iniciarLectura();
    try {
      const lectura = await request<LecturaMapa>('/rutas/explorar', {
        query: { origenId, destinoId, ...filtro, limit: 100, incluirRegreso: origenId && destinoId ? 'true' : undefined },
      });
      if (id !== routeRequestId.value) return;
      const vigentes = aplicarLectura(lectura, turno);
      if (!vigentes) return;
      rutas.value = vigentes;
      routeSearch.value = { origenId, destinoId, clave, status: 'success' };
    } catch {
      if (id !== routeRequestId.value) return;
      rutas.value = [];
      routeSearch.value = { origenId, destinoId, clave, status: 'error' };
    }
  }
  return { aeropuertos, rutas, rememberAirport, findAirportByCode, iniciarLectura, aplicarLectura, loadRoutes };
}
