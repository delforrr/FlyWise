import { onMounted, shallowRef, watch } from 'vue';
import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { useSolicitudVigente } from '~/shared/composables/useSolicitudVigente';
import { createMapaService } from '../services/mapaService';
import type { ConexionesEscala } from '../types/map';

export interface ParEscalas { origenId: string; destinoId: string; periodo?: string | null }

/** Alternativas con una escala del par; estado explícito para carga, vacío y error. */
export function useConexionesEscala(par: () => ParEscalas) {
  const servicio = createMapaService(useBackendRequest({ notificarError: false }));
  const lectura = useSolicitudVigente();
  const resultado = shallowRef<ConexionesEscala | null>(null);
  const estado = shallowRef<'pending' | 'success' | 'error'>('pending');

  async function consultar() {
    const { origenId, destinoId, periodo } = par();
    lectura.cancelar();
    resultado.value = null;
    estado.value = 'pending';
    const signal = lectura.iniciar();
    try {
      const respuesta = await servicio.escalas({ origenId, destinoId, ...(periodo ? { periodo } : {}) }, signal);
      if (signal.aborted) return;
      resultado.value = respuesta;
      estado.value = 'success';
    } catch {
      if (!signal.aborted) estado.value = 'error';
    }
  }

  onMounted(() => {
    watch(() => [par().origenId, par().destinoId, par().periodo] as const, () => void consultar(), { immediate: true, flush: 'sync' });
  });

  return { resultado, estado, reintentar: consultar };
}
