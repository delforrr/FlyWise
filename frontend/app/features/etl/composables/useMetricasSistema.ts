import { ref } from 'vue';
import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { mensajeBackend } from '~/shared/services/http';
import { createMonitoreoService } from '../services/monitoreoService';
import type { EstadisticasSistema } from '../types/monitoreo';

/** Métricas del sistema (RF-06.2): totales, aporte por fuente y latencia de la API. */
export function useMetricasSistema() {
  const servicio = createMonitoreoService(useBackendRequest({ notificarError: false }));
  const estadisticas = ref<EstadisticasSistema | null>(null);
  const cargando = ref(false);
  const error = ref<string | null>(null);

  async function cargar() {
    cargando.value = true;
    try {
      estadisticas.value = await servicio.estadisticas();
      error.value = null;
    } catch (causa) {
      error.value = mensajeBackend(causa) ?? 'No se pudieron consultar las métricas del sistema.';
    } finally {
      cargando.value = false;
    }
  }

  return { estadisticas, cargando, error, cargar };
}
