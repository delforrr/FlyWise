import { ref } from "vue";
import { useBackendRequest } from "~/shared/composables/useBackendRequest";
import { useListadoPaginado } from "~/shared/composables/useListadoPaginado";
import { createBtsService, type CorrespondenciaBts, type TipoCorrespondenciaBts } from "../services/btsService";

export type { CorrespondenciaBts };

/** Códigos de BTS (aeropuertos y operadores DOT) que todavía no tienen entidad en el catálogo. */
export function useCorrespondenciasBts() {
  const servicio = createBtsService(useBackendRequest({ notificarError: false }));
  const tipo = ref<TipoCorrespondenciaBts>("aeropuertos");
  const { registros: pendientes, total, pagina, cargando, error, cargar, reiniciar } = useListadoPaginado<CorrespondenciaBts>({
    filtros: () => tipo.value,
    leer: ({ pagina, signal }) => servicio.pendientes(tipo.value, pagina, signal),
    mensajeError: () => "No se pudieron cargar las correspondencias de BTS.",
  });

  /** Vincula el código con una entidad del catálogo y vuelve a la primera página de pendientes. */
  async function vincular(identificador: string, entidadId: string) {
    await servicio.vincular(tipo.value, identificador, entidadId);
    await reiniciar();
  }

  return { tipo, pendientes, total, pagina, cargando, error, cargar, vincular };
}
