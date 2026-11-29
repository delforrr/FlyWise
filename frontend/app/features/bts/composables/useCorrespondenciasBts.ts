import { useBackendRequest } from "~/shared/composables/useBackendRequest";
import { usePaginaPorFiltro } from "~/shared/composables/usePaginaPorFiltro";
import { createBtsService, type CorrespondenciaBts, type TipoCorrespondenciaBts } from "../services/btsService";

export type { CorrespondenciaBts };
export const LIMITE_CORRESPONDENCIAS_BTS = 20;

/** Códigos de BTS (aeropuertos y operadores DOT) que todavía no tienen entidad en el catálogo. */
export function useCorrespondenciasBts() {
  const servicio = createBtsService(useBackendRequest({ notificarError: false }));
  const tipo = ref<TipoCorrespondenciaBts>("aeropuertos");
  const pendientes = ref<CorrespondenciaBts[]>([]);
  const total = ref(0);
  const pagina = usePaginaPorFiltro(() => tipo.value);
  /** Pide releer la página vigente aunque ningún filtro haya cambiado. */
  const recarga = ref(0);
  const cargando = ref(false);
  const error = ref("");

  async function cargar() {
    cargando.value = true;
    error.value = "";
    try {
      const respuesta = await servicio.pendientes(tipo.value, pagina.value);
      pendientes.value = respuesta.datos;
      total.value = respuesta.total;
    } catch {
      error.value = "No se pudieron cargar las correspondencias de BTS.";
    } finally {
      cargando.value = false;
    }
  }

  /** Vincula el código con una entidad del catálogo y vuelve a la primera página de pendientes. */
  async function vincular(identificador: string, entidadId: string) {
    await servicio.vincular(tipo.value, identificador, entidadId);
    pagina.value = 1;
    recarga.value++;
  }

  // Un solo watch: cambiar el tipo también lleva la página a 1 y ambos cambios producen una lectura.
  watch([tipo, pagina, recarga], () => void cargar());

  return { tipo, pendientes, total, pagina, cargando, error, cargar, vincular };
}
