import { refDebounced } from "@vueuse/core";
import { ref, watch } from "vue";
import { useBackendRequest } from "~/shared/composables/useBackendRequest";
import { usePaginaPorFiltro } from "~/shared/composables/usePaginaPorFiltro";
import { useSolicitudVigente } from "~/shared/composables/useSolicitudVigente";
import { createPaisesService, type PaisAdministracion } from "../services/paisesService";

const ESPERA_BUSQUEDA_MS = 250;

/** Consulta paginada de países; la importación de catálogos es su única entrada. */
export function usePaisesAdministracion(limite = 20) {
  const servicio = createPaisesService(useBackendRequest());
  const paises = ref<PaisAdministracion[]>([]);
  const total = ref(0);
  const busqueda = ref("");
  const busquedaAplicada = refDebounced(busqueda, ESPERA_BUSQUEDA_MS);
  // Una búsqueda nueva vuelve a la primera página.
  const pagina = usePaginaPorFiltro(() => busquedaAplicada.value);
  const cargando = ref(false);
  const error = ref("");
  const lectura = useSolicitudVigente();

  async function cargar() {
    const signal = lectura.iniciar();
    cargando.value = true;
    error.value = "";
    try {
      const resultado = await servicio.listar(
        { busqueda: busquedaAplicada.value.trim() || undefined, pagina: pagina.value, limite },
        signal,
      );
      if (signal.aborted) return;
      paises.value = resultado.datos;
      total.value = resultado.total;
    } catch {
      if (!signal.aborted) error.value = "No pudimos cargar los países. Intentá nuevamente.";
    } finally {
      if (!signal.aborted) cargando.value = false;
    }
  }
  watch([busquedaAplicada, pagina], () => void cargar());

  return { paises, total, pagina, limite, busqueda, cargando, error, cargar };
}
