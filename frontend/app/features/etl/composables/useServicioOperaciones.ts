import { ref } from 'vue';
import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { createAeropuertosService } from '~/shared/services/aeropuertos';
import type { Aeropuerto } from '~/shared/types/airport';
import { mapAeropuerto } from '~/shared/utils/aeropuerto';
import type { DatosServicioOperaciones } from '../services/etlService';
import { useEtlData } from './useEtlData';

/** Alta y edición de un servicio de operaciones (OAG o BTS). */
export function useServicioOperaciones() {
  const { servicio, refresh } = useEtlData();
  const aeropuertosService = createAeropuertosService(useBackendRequest());
  /** Extremos ya configurados, para que los selectores de tramo muestren su etiqueta. */
  const aeropuertosTramos = ref<Aeropuerto[]>([]);

  /** Un fallo deja el selector sin etiqueta: la selección se conserva igual. */
  function precargarAeropuertos(ids: (string | undefined)[]) {
    for (const id of new Set(ids)) {
      if (!id) continue;
      void aeropuertosService.detalle(id)
        .then((registro) => { aeropuertosTramos.value = [...aeropuertosTramos.value, mapAeropuerto({ ...registro, cantidadRutas: 0 })]; })
        .catch(() => undefined);
    }
  }

  return {
    guardar: (datos: DatosServicioOperaciones, id?: string) => servicio.guardarServicioOperaciones(datos, id),
    aeropuertosTramos,
    precargarAeropuertos,
    refresh,
  };
}
