import { ref, shallowRef } from 'vue';
import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { useCargasFuente } from '~/shared/composables/useCargasFuente';
import { createCargasVuelosService } from '~/shared/services/cargasVuelos';
import type { Periodo } from '~/shared/types/periodo';
import { mensajeError } from '~/shared/utils/errores';
import { createBtsService, type MesPublicadoBts } from '../services/btsService';

/** Panel BTS: meses publicados, carga mensual e historial. */
export function usePanelBts() {
  const servicio = createBtsService(useBackendRequest({ notificarError: false }));
  const vuelos = createCargasVuelosService(useBackendRequest({ notificarError: false }));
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
    // Sin período, el backend toma el último mes que publicó BTS.
    ejecutar: (periodo?: Periodo) => vuelos.iniciar({ alcance: 'mensual', ...(periodo && { periodo }) }),
    reintentar: servicio.reintentar,
  }, 'BTS', cargarMeses);

  const actualizar = () => Promise.all([cargas.actualizar(), cargarMeses()]);

  return { meses, errorMeses, cargas, actualizar };
}
