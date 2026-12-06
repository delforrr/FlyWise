import { useOnline } from "@vueuse/core";

/**
 * Estado de la PWA para la interfaz: si hay conexión y si el service worker tiene una
 * versión nueva esperando. `$pwa` solo existe en el cliente y con el módulo activo.
 */
export function useEstadoPwa() {
  const enLinea = useOnline();
  const { $pwa } = useNuxtApp();
  const hayActualizacion = computed(() => Boolean($pwa?.needRefresh));

  async function actualizar() {
    await $pwa?.updateServiceWorker(true);
  }

  function descartarActualizacion() {
    void $pwa?.cancelPrompt();
  }

  return { enLinea, hayActualizacion, actualizar, descartarActualizacion };
}
