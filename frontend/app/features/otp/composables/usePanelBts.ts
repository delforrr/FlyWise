import { ref, shallowRef } from 'vue';
import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { useCargasFuente } from '~/shared/composables/useCargasFuente';
import { mensajeError } from '~/shared/utils/errores';
import { createBtsService, type MesPublicadoBts } from '../services/btsService';

/** Panel BTS: meses publicados, historial de cargas. */
export function usePanelBts() {
  const servicio = createBtsService(useBackendRequest({ notificarError: false }));
  const meses = shallowRef<MesPublicadoBts[]>([]);
  const errorMeses = ref('');

  async function cargarMeses() {
    errorMeses.value = '';
    try {
      meses.value = await servicio.cobertura();
    } catch (causa) {
      errorMeses.value = mensajeError(causa, 'No se pudieron consultar los meses publicados');
    }
  }

  const cargas = useCargasFuente({
    estado: servicio.estado,
    ejecuciones: servicio.cargas,
    reintentar: servicio.reintentar,
  }, 'BTS', cargarMeses);

  const actualizar = () => Promise.all([cargas.actualizar(), cargarMeses()]);

  return { meses, errorMeses, cargas, actualizar };
}
