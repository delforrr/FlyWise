import { ref } from 'vue';
import { useAuth } from '~/features/auth/composables/useAuth';
import { conectarFlujoMonitoreo } from '../services/monitoreoService';
import type { InstantaneaMonitoreo } from '../types/monitoreo';

export const ESPERA_INICIAL_MS = 1000;
export const ESPERA_MAXIMA_MS = 30000;

/** Espera `ms` o hasta que se aborte la señal, lo que ocurra primero. */
function dormir(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolver) => {
    const temporizador = setTimeout(resolver, ms);
    signal.addEventListener('abort', () => { clearTimeout(temporizador); resolver(); }, { once: true });
  });
}

/**
 * Estado de colas y ejecuciones en vivo desde el SSE del backend. Se reconecta con retroceso
 * exponencial (y renueva el JWT si el stream responde 401) hasta que se llama a `detener`.
 */
export function useMonitoreoEnVivo() {
  const auth = useAuth();
  const instantanea = ref<InstantaneaMonitoreo | null>(null);
  const conectado = ref(false);
  const error = ref<string | null>(null);
  let controlador: AbortController | null = null;

  async function mantener(signal: AbortSignal) {
    let espera = ESPERA_INICIAL_MS;
    while (!signal.aborted) {
      try {
        await auth.authenticatedRequest((token) => conectarFlujoMonitoreo({
          token,
          signal,
          alRecibir(datos) {
            instantanea.value = datos;
            conectado.value = true;
            error.value = null;
            espera = ESPERA_INICIAL_MS;
          },
          alFallar(mensaje) { error.value = mensaje; },
        }));
      } catch {
        if (signal.aborted) return;
        error.value = 'Sin conexión con el monitoreo en vivo. Reintentando…';
      }
      conectado.value = false;
      await dormir(espera, signal);
      espera = Math.min(espera * 2, ESPERA_MAXIMA_MS);
    }
  }

  function iniciar() {
    if (controlador) return;
    controlador = new AbortController();
    void mantener(controlador.signal);
  }

  function detener() {
    controlador?.abort();
    controlador = null;
    conectado.value = false;
  }

  return { instantanea, conectado, error, iniciar, detener };
}
