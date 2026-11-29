import { useBackendRequest } from "~/shared/composables/useBackendRequest";
import { useListadoPaginado } from "~/shared/composables/useListadoPaginado";
import { LIMITE_PAGINA } from "~/shared/services/http";
import { createPaisesService, type PaisAdministracion } from "../services/paisesService";

/** Consulta paginada de países; la importación de catálogos es su única entrada. */
export function usePaisesAdministracion(limite = LIMITE_PAGINA) {
  const servicio = createPaisesService(useBackendRequest());
  const { registros: paises, total, pagina, busqueda, cargando, error, cargar } = useListadoPaginado<PaisAdministracion>({
    leer: ({ pagina, busqueda, signal }) => servicio.listar({ busqueda: busqueda || undefined, pagina, limite }, signal),
    mensajeError: () => "No pudimos cargar los países. Intentá nuevamente.",
  });

  return { paises, total, pagina, limite, busqueda, cargando, error, cargar };
}
