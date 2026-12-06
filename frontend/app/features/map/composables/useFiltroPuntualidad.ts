import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import type { Periodo } from '~/shared/types/periodo';
import { createMapaService } from '../services/mapaService';
import type { OpcionesPuntualidad } from '../types/map';

/** Sin riesgo máximo (100 %) el filtro de riesgo está desactivado. */
export const RIESGO_SIN_FILTRO = 100;

/**
 * Una fecha (AAAA-MM-DD) o aerolínea vacías delegan la elección al backend: último mes publicado y
 * todas. La fecha se lleva allí al mismo mes del último año con datos. `riesgoMaximo` es el riesgo de
 * retraso (100 − OTP-15) tolerado, en pasos de 5.
 */
export interface FiltroPuntualidad {
  fecha: string;
  aerolineaId: string;
  riesgoMaximo: number;
}

export const claveFiltroPuntualidad = ({ fecha, aerolineaId, riesgoMaximo }: FiltroPuntualidad) =>
  `${fecha}/${aerolineaId}/${riesgoMaximo}`;

/** Parámetros de consulta del backend; lo que no filtra se omite. */
export function consultaDeFiltro({ fecha, aerolineaId, riesgoMaximo }: FiltroPuntualidad) {
  return {
    fecha: fecha || undefined,
    aerolineaId: aerolineaId || undefined,
    riesgoMaximo: riesgoMaximo < RIESGO_SIN_FILTRO ? riesgoMaximo : undefined,
  };
}

export function useFiltroPuntualidad() {
  const servicio = createMapaService(useBackendRequest({ notificarError: false }));
  const filtro = useState<FiltroPuntualidad>('mapa-puntualidad-filtro', () => ({ fecha: '', aerolineaId: '', riesgoMaximo: RIESGO_SIN_FILTRO }));
  /** Mes que resolvió la última lectura del mapa; null si no hay publicación en la ventana. */
  const periodoVigente = useState<Periodo | null>('mapa-puntualidad-periodo', () => null);
  const opciones = useState<OpcionesPuntualidad | null>('mapa-puntualidad-opciones', () => null);
  const cargandoOpciones = useState('mapa-puntualidad-cargando-opciones', () => false);
  const errorOpciones = useState('mapa-puntualidad-error-opciones', () => false);
  /** Se incrementa para volver a leer el mapa sin cambiar el filtro. */
  const recarga = useState('mapa-puntualidad-recarga', () => 0);
  const consulta = computed(() => consultaDeFiltro(filtro.value));

  async function cargarOpciones(actualizar = false) {
    if (cargandoOpciones.value || (opciones.value && !actualizar)) return;
    cargandoOpciones.value = true;
    errorOpciones.value = false;
    try {
      const datos = await servicio.opcionesPuntualidad();
      opciones.value = datos;
      const { aerolineaId } = filtro.value;
      filtro.value = {
        ...filtro.value,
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
