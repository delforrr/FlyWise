import { useCatalog } from '~/features/map/composables/useCatalog';
import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import type { FlightRoute } from '~/shared/types/route';
import type { PaisRef } from '~/shared/types/pais';
import { useFiltroPuntualidad } from './useFiltroPuntualidad';
import { createMapaService } from '../services/mapaService';

export const MAP_CONTINENTS = [
  { value: 'AF', label: 'África' }, { value: 'NA', label: 'América del Norte' },
  { value: 'SA', label: 'América del Sur' }, { value: 'AN', label: 'Antártida' },
  { value: 'AS', label: 'Asia' }, { value: 'EU', label: 'Europa' }, { value: 'OC', label: 'Oceanía' },
];
export interface GlobalMapFilter {
  mode: 'global' | 'domestic' | 'paises' | 'continents';
  limit: number;
  paisOrigenId?: string;
  paisDestinoId?: string;
  continenteOrigen?: string;
  continenteDestino?: string;
}

/** Panel de filtros del mapa global; mientras está abierto, los atajos del mapa (useShortcuts) se desactivan. */
export const useFiltroGlobalAbierto = () => useState('global_map_modal', () => false);

export function useGlobalMap() {
  const servicio = createMapaService(useBackendRequest());
  const filter = useState<GlobalMapFilter>('global_map_filter', () => ({ mode: 'global', limit: 50 }));
  const isOpen = useFiltroGlobalAbierto();
  /** Una ruta por conexión, ya elegida y con su puntualidad por el backend. */
  const visibleRoutes = useState<FlightRoute[]>('global_map_routes', () => []);
  const loading = useState('global_map_loading', () => false);
  const error = useState<string | null>('global_map_error', () => null);
  const requestId = useState('global_map_request', () => 0);
  const paises = useState<PaisRef[]>('global_map_countries', () => []);
  const countriesLoading = useState('global_map_countries_loading', () => false);
  const countriesError = useState<string | null>('global_map_countries_error', () => null);
  const fitTrigger = useState('global_map_fit', () => 0);
  /** Un reencuadre pedido sobrevive a las recargas por filtro que lleguen antes de su respuesta. */
  const encuadrePendiente = useState('global_map_fit_pending', () => false);
  const { consulta } = useFiltroPuntualidad();
  const { iniciarLectura, aplicarLectura } = useCatalog();

  /** Con reencuadrar en false (cambio de puntualidad) se conservan los arcos y la cámara hasta la respuesta. */
  async function leer(reencuadrar: boolean) {
    const id = ++requestId.value;
    const turno = iniciarLectura();
    loading.value = true;
    error.value = null;
    if (reencuadrar) { visibleRoutes.value = []; encuadrePendiente.value = true; }
    try {
      const lectura = await servicio.rutasGlobales({ ...filter.value, ...consulta.value });
      if (id !== requestId.value) return;
      const rutas = aplicarLectura(lectura, turno);
      if (!rutas) return;
      visibleRoutes.value = rutas;
      if (encuadrePendiente.value) { encuadrePendiente.value = false; fitTrigger.value++; }
    } catch {
      if (id === requestId.value) error.value = 'No se pudieron cargar las conexiones. Intentá de nuevo.';
    } finally {
      if (id === requestId.value) loading.value = false;
    }
  }

  const load = () => leer(true);
  const reload = () => leer(false);

  async function loadCountries() {
    if (paises.value.length || countriesLoading.value) return;
    countriesLoading.value = true;
    countriesError.value = null;
    try {
      const result = await servicio.paises();
      paises.value = result.filter(pais => pais.continent);
    } catch {
      // Vista pública: sin detalles internos de la petición.
      countriesError.value = 'No se pudieron cargar los países.';
    } finally { countriesLoading.value = false; }
  }

  return { filter, isOpen, visibleRoutes, loading, error, paises, countriesLoading, countriesError, fitTrigger, load, reload, loadCountries };
}
