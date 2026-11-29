import { createCatalogosService } from '~/features/catalogos/services/catalogosService';
import { useCatalog } from '~/features/rutas/composables/useCatalog';
import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { mapAeropuerto } from '~/shared/utils/aeropuerto';
import type { AeropuertoCatalogoApi } from '~/types/airport';
import type { DatosServicioOperaciones } from '../services/etlService';
import { useEtlData } from './useEtlData';

/** Alta y edición de un servicio de operaciones (OAG o BTS). */
export function useServicioOperaciones() {
  const { servicio, refresh } = useEtlData();
  const catalogos = createCatalogosService(useBackendRequest());
  const { rememberAirport } = useCatalog();

  /**
   * Los selectores de tramo muestran aeropuertos conocidos por la sesión: los extremos ya
   * configurados se leen del catálogo. Un fallo deja el selector con el identificador.
   */
  function precargarAeropuertos(ids: (string | undefined)[]) {
    for (const id of new Set(ids)) {
      if (!id) continue;
      void catalogos.detalle('aeropuertos', id)
        .then(a => rememberAirport(mapAeropuerto({ ...(a as unknown as Omit<AeropuertoCatalogoApi, 'cantidadRutas'>), cantidadRutas: 0 })))
        .catch(() => undefined);
    }
  }

  return {
    guardar: (datos: DatosServicioOperaciones, id?: string) => servicio.guardarServicioOperaciones(datos, id),
    precargarAeropuertos,
    refresh,
  };
}
