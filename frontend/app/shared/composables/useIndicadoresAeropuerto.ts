import { onMounted, ref, shallowRef, watch } from 'vue';
import { createIndicadoresAeropuertoService } from '../services/indicadoresAeropuertoService';
import type { IndicadoresAeropuerto } from '../types/indicadoresAeropuerto';
import { useBackendRequest } from './useBackendRequest';
import { useSolicitudVigente } from './useSolicitudVigente';

const VIGENCIA_MS = 5 * 60_000;
/** Solo se llena en el cliente (tras montar): no se comparte entre pedidos del servidor. */
const cache = new Map<string, { datos: IndicadoresAeropuerto; vence: number }>();
export const olvidarIndicadores = () => cache.clear();

/**
 * Puntualidad y actividad publicadas de un aeropuerto. `esperaMs` evita pedir mientras el
 * cursor solo pasa por encima.
 */
export function useIndicadoresAeropuerto(aeropuertoId: () => string, { esperaMs = 0 } = {}) {
  const servicio = createIndicadoresAeropuertoService(useBackendRequest({ notificarError: false }));
  const datos = shallowRef<IndicadoresAeropuerto | null>(null);
  const estado = ref<'cargando' | 'listo' | 'error'>('cargando');
  const lectura = useSolicitudVigente();
  let espera: ReturnType<typeof setTimeout> | undefined;

  async function leer(id: string) {
    const signal = lectura.iniciar();
    try {
      const respuesta = await servicio.leer(id, signal);
      if (signal.aborted) return;
      cache.set(id, { datos: respuesta, vence: Date.now() + VIGENCIA_MS });
      datos.value = respuesta;
      estado.value = 'listo';
    } catch {
      if (!signal.aborted) estado.value = 'error';
    }
  }

  function pedir(id: string) {
    clearTimeout(espera);
    lectura.cancelar();
    const guardado = cache.get(id);
    const vigente = guardado && guardado.vence > Date.now() ? guardado.datos : null;
    datos.value = vigente;
    estado.value = vigente ? 'listo' : 'cargando';
    if (vigente) return;
    if (esperaMs) espera = setTimeout(() => void leer(id), esperaMs);
    else void leer(id);
  }

  onMounted(() => watch(aeropuertoId, (id, _anterior, limpiar) => {
    limpiar(() => clearTimeout(espera));
    pedir(id);
  }, { immediate: true }));
  return { datos, estado };
}
