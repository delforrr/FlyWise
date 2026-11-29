import { ref, watch } from "vue";
import { useBackendRequest } from "~/shared/composables/useBackendRequest";
import type { ReferenciaCatalogo } from "../schemas/catalogos";
import { createCatalogosService, type RecursoReferencia } from "../services/catalogosService";

/** Espera antes de buscar mientras se escribe; al cambiar de recurso se carga sin demora. */
const ESPERA_BUSQUEDA_MS = 250;

/**
 * Opciones de referencia de un catálogo para un selector con búsqueda remota.
 * El estado se crea antes que la búsqueda porque esta suele derivarse de las opciones (la selección vigente);
 * `vigilar` arranca la carga. Cada cambio cancela la solicitud anterior y un error deja un mensaje.
 */
export function useReferenciasCatalogo() {
  const servicio = createCatalogosService(useBackendRequest());
  const opciones = ref<ReferenciaCatalogo[]>([]);
  const cargando = ref(false);
  const error = ref("");

  function vigilar(recurso: () => Exclude<RecursoReferencia, "rutas">, busqueda: () => string): void {
    watch(
    [recurso, busqueda],
    ([actual, texto], anterior, limpiar) => {
      if (actual !== anterior?.[0] || texto) opciones.value = [];
      const controller = new AbortController();
      cargando.value = true;
      error.value = "";
      const { signal } = controller;
      async function cargar() {
        try {
          const registros = await servicio.referencias(actual, texto, signal);
          if (!signal.aborted) opciones.value = registros;
        } catch {
          if (!signal.aborted) error.value = "No pudimos cargar las opciones.";
        } finally {
          if (!signal.aborted) cargando.value = false;
        }
      }
      let timer: ReturnType<typeof setTimeout> | undefined;
      limpiar(() => {
        clearTimeout(timer);
        controller.abort();
      });
      if (actual === anterior?.[0]) timer = setTimeout(cargar, ESPERA_BUSQUEDA_MS);
      else void cargar();
    },
    { immediate: true },
  );
  }

  return { opciones, cargando, error, vigilar };
}
