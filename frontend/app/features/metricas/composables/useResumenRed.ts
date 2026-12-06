import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { createResumenService } from '../services/resumenService';
import type { ResumenRed } from '../types/resumen';

/** Resumen público de la red para la portada, con estados de carga, error y sin datos. */
export function useResumenRed() {
  const servicio = createResumenService(useBackendRequest({ notificarError: false }));
  const resumen = useState<ResumenRed | null>('metricas-resumen', () => null);
  const cargando = useState('metricas-resumen-cargando', () => false);
  const error = useState('metricas-resumen-error', () => false);
  /** Hay resumen pero sin período publicado: la red todavía no tiene puntualidad. */
  const sinDatos = computed(() => resumen.value !== null && resumen.value.otp15 === null);

  async function cargar() {
    if (cargando.value || resumen.value) return;
    cargando.value = true;
    error.value = false;
    try {
      resumen.value = await servicio.resumen();
    } catch {
      error.value = true;
    } finally {
      cargando.value = false;
    }
  }

  return { resumen, cargando, error, sinDatos, cargar };
}
