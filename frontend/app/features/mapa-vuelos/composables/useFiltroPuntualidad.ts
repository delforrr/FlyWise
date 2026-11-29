import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import type { Periodo } from '~/types/periodo';

/** Un mes o aerolínea vacíos delegan la elección al backend: último mes publicado y todas. */
export interface FiltroPuntualidad {
  periodo: Periodo;
  aerolineaId: string;
}
export interface OpcionesPuntualidad {
  /** Último mes publicado de la ventana; null si no hay ninguno. */
  periodoInicial: Periodo | null;
  /** Doce meses cerrados que acepta el backend, del más reciente al más antiguo. */
  periodos: Periodo[];
  /** Meses de la ventana con puntualidad publicada. */
  publicados: Periodo[];
  aerolineas: { id: string; nombre: string; iata: string | null }[];
}

export const claveFiltroPuntualidad = ({ periodo, aerolineaId }: FiltroPuntualidad) => `${periodo}/${aerolineaId}`;

export function useFiltroPuntualidad() {
  const request = useBackendRequest({ notificarError: false });
  const filtro = useState<FiltroPuntualidad>('mapa-puntualidad-filtro', () => ({ periodo: '', aerolineaId: '' }));
  /** Mes que resolvió la última lectura del mapa; null si no hay publicación en la ventana. */
  const periodoVigente = useState<Periodo | null>('mapa-puntualidad-periodo', () => null);
  const opciones = useState<OpcionesPuntualidad | null>('mapa-puntualidad-opciones', () => null);
  const cargandoOpciones = useState('mapa-puntualidad-cargando-opciones', () => false);
  const errorOpciones = useState('mapa-puntualidad-error-opciones', () => false);
  /** Se incrementa para volver a leer el mapa sin cambiar el filtro. */
  const recarga = useState('mapa-puntualidad-recarga', () => 0);
  const consulta = computed(() => ({
    periodo: filtro.value.periodo || undefined,
    aerolineaId: filtro.value.aerolineaId || undefined,
  }));

  async function cargarOpciones(actualizar = false) {
    if (cargandoOpciones.value || (opciones.value && !actualizar)) return;
    cargandoOpciones.value = true;
    errorOpciones.value = false;
    try {
      const datos = await request<OpcionesPuntualidad>('/metricas/mapa/opciones');
      opciones.value = datos;
      const { periodo, aerolineaId } = filtro.value;
      filtro.value = {
        periodo: datos.periodos.includes(periodo) ? periodo : '',
        aerolineaId: datos.aerolineas.some(({ id }) => id === aerolineaId) ? aerolineaId : '',
      };
    } catch {
      errorOpciones.value = true;
    } finally {
      cargandoOpciones.value = false;
    }
  }

  async function actualizar() {
    const anterior = claveFiltroPuntualidad(filtro.value);
    await cargarOpciones(true);
    if (anterior === claveFiltroPuntualidad(filtro.value)) recarga.value++;
  }

  return { filtro, consulta, periodoVigente, opciones, cargandoOpciones, errorOpciones, recarga, cargarOpciones, actualizar };
}
