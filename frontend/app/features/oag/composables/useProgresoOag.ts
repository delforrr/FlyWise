import { computed, onMounted, ref, shallowRef } from 'vue';
import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { useSondeo } from '~/shared/composables/useSondeo';
import { mensajeError } from '~/shared/utils/errores';
import { cargaEnCurso } from '~/shared/utils/presentacionCarga';
import { createOagService } from '../services/oagService';
import type { ProgresoOag } from '../types/oag';

/** Cada cuánto se relee una carga en curso: OAG avanza una página cada ~6 s. */
export const INTERVALO_PROGRESO_MS = 5000;

/** Avance de la carga mensual: se relee mientras haya una carga en curso. */
export function useProgresoOag() {
  const servicio = createOagService(useBackendRequest({ notificarError: false }));
  const vista = shallowRef<ProgresoOag | null>(null);
  const error = ref('');
  const errorConsumo = ref('');
  const guardandoConsumo = ref(false);
  const enCurso = computed(() => cargaEnCurso(vista.value?.carga));

  const sondeo = useSondeo(async (signal) => {
    try {
      vista.value = await servicio.progreso(signal);
      error.value = '';
    } catch (causa) {
      if (signal.aborted) return false;
      error.value = mensajeError(causa, 'No se pudo leer el avance de la carga');
    }
    return enCurso.value;
  }, INTERVALO_PROGRESO_MS);

  /** Corrige las llamadas usadas en el mes (p. ej. fuera del sistema). */
  async function fijarConsumo(usadas: number) {
    guardandoConsumo.value = true;
    errorConsumo.value = '';
    try {
      const consumo = await servicio.fijarConsumo(usadas);
      if (vista.value) vista.value = { ...vista.value, consumo };
      return true;
    } catch (causa) {
      errorConsumo.value = mensajeError(causa, 'No se pudo corregir el consumo');
      return false;
    } finally {
      guardandoConsumo.value = false;
    }
  }

  // useSondeo deja de consultar al cerrarse el componente.
  onMounted(() => void sondeo.ejecutar());
  return {
    vista, error, enCurso, errorConsumo, guardandoConsumo,
    actualizar: sondeo.ejecutar,
    fijarConsumo,
  };
}
