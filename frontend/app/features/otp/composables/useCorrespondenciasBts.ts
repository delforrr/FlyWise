import { ref } from "vue";
import { useBackendRequest } from "~/shared/composables/useBackendRequest";
import { useListadoPaginado } from "~/shared/composables/useListadoPaginado";
import { createBtsService, type CorrespondenciaBts, type EstadoCorrespondenciaBts, type TipoCorrespondenciaBts } from "../services/btsService";

export type { CorrespondenciaBts };

/** Códigos de BTS (aeropuertos y operadores DOT) que todavía no tienen entidad en el catálogo. */
export function useCorrespondenciasBts() {
  const servicio = createBtsService(useBackendRequest({ notificarError: false }));
  const tipo = ref<TipoCorrespondenciaBts>("aeropuertos");
  const estado = ref<EstadoCorrespondenciaBts>("pendiente");
  const { registros: pendientes, total, pagina, cargando, error, cargar, reiniciar } = useListadoPaginado<CorrespondenciaBts>({
    filtros: () => [tipo.value, estado.value],
    leer: ({ pagina, signal }) => servicio.pendientes(tipo.value, estado.value, pagina, signal),
    mensajeError: () => "No se pudieron cargar las correspondencias de BTS.",
  });

  /** Vincula el código con una entidad del catálogo y vuelve a la primera página de pendientes. */
  async function vincular(identificador: string, entidadId: string) {
    await servicio.vincular(tipo.value, identificador, entidadId);
    await reiniciar();
  }

  /** Rechaza o restaura un código; la lista vuelve a la primera página. */
  async function cambiarRechazo(identificador: string, rechazado: boolean) {
    await servicio.cambiarRechazo(tipo.value, identificador, rechazado);
    await reiniciar();
  }

  /** Rechaza todos los pendientes del tipo, no solo los de la página. */
  async function rechazarTodo() {
    const { rechazadas } = await servicio.rechazarTodo(tipo.value);
    await reiniciar();
    return rechazadas;
  }

  return { tipo, estado, pendientes, total, pagina, cargando, error, cargar, vincular, cambiarRechazo, rechazarTodo };
}
