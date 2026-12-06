import { computed, ref } from 'vue';
import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { mensajeBackend } from '~/shared/services/http';
import { useSolicitudVigente } from '~/shared/composables/useSolicitudVigente';
import { createOagService } from '../services/oagService';
import type { EjecucionOag, EstadoOag } from '../types/oag';

/** Panel OAG: lecturas silenciosas; cada acción presenta su propio error (`notificarError: false`). */
export function useOag() {
  const servicio = createOagService(useBackendRequest({ notificarError: false }));
  const estado = ref<EstadoOag | null>(null);
  const ejecuciones = ref<EjecucionOag[]>([]);
  const cargando = ref(false);
  const guardando = ref(false);
  const error = ref('');
  const aviso = ref('');
  const lectura = useSolicitudVigente();

  /** Qué impide ejecutar ahora; null si se puede. La cuota no bloquea: solo demora la carga. */
  const bloqueo = computed(() => {
    if (!estado.value) return null;
    if (!estado.value.credencialConfigurada) return 'OAG no tiene credencial configurada (OAG_SUBSCRIPTION_KEY). Configurala en el servidor para ejecutar cargas.';
    if (estado.value.pausado) return 'El servicio OAG está pausado. Reanudalo en Servicios para ejecutar cargas.';
    return null;
  });
  const esperaCuotaSegundos = computed(() => Math.ceil((estado.value?.esperaCuotaMs ?? 0) / 1000));

  async function cargar() {
    const signal = lectura.iniciar();
    cargando.value = true;
    try {
      const [nuevoEstado, filas] = await Promise.all([servicio.estado(signal), servicio.ejecuciones(signal)]);
      if (signal.aborted) return;
      estado.value = nuevoEstado;
      ejecuciones.value = filas;
      error.value = '';
    } catch (causa) {
      if (!signal.aborted) error.value = mensajeBackend(causa) ?? 'No pudimos consultar OAG.';
    } finally {
      if (!signal.aborted) cargando.value = false;
    }
  }

  async function mutar(accion: () => Promise<unknown>, exito: string, fallo: string) {
    guardando.value = true;
    error.value = '';
    aviso.value = '';
    try {
      await accion();
      aviso.value = exito;
      await cargar();
    } catch (causa) {
      error.value = mensajeBackend(causa) ?? fallo;
    } finally {
      guardando.value = false;
    }
  }

  const ejecutar = () => mutar(() => servicio.ejecutar(), 'Carga encolada. Actualizá para ver su avance.', 'No se pudo solicitar la carga OAG.');
  const reintentar = (ejecucionId: string) => mutar(() => servicio.reintentar(ejecucionId), 'Reintento encolado.', 'No se pudo reintentar la carga OAG.');

  return { estado, ejecuciones, cargando, guardando, error, aviso, bloqueo, esperaCuotaSegundos, cargar, ejecutar, reintentar };
}
