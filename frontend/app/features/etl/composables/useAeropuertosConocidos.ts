import { ref } from 'vue';
import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { createAeropuertosService } from '~/shared/services/aeropuertos';
import type { Aeropuerto } from '~/shared/types/airport';
import { mapAeropuerto } from '~/shared/utils/aeropuerto';

/** Extremos ya configurados, para que los selectores de aeropuerto muestren su etiqueta. */
export function useAeropuertosConocidos() {
  const servicio = createAeropuertosService(useBackendRequest());
  const conocidos = ref<Aeropuerto[]>([]);

  /** Un fallo deja el selector sin etiqueta: la selección se conserva igual. */
  function precargar(ids: (string | undefined)[]) {
    for (const id of new Set(ids)) {
      if (!id) continue;
      void servicio.detalle(id)
        .then((registro) => { conocidos.value = [...conocidos.value, mapAeropuerto({ ...registro, cantidadRutas: 0 })]; })
        .catch(() => undefined);
    }
  }
  return { conocidos, precargar };
}
