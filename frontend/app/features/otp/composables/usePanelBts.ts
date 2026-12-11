import { ref, shallowRef } from 'vue';
import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { useCargasFuente } from '~/shared/composables/useCargasFuente';
import { useTramosFuente } from '~/shared/composables/useTramosFuente';
import { mensajeError } from '~/shared/utils/errores';
import { createBtsService, type MesPublicadoBts } from '../services/btsService';

/** Panel BTS: tramos con métricas, meses publicados e historial de cargas. */
export function usePanelBts() {
  const servicio = createBtsService(useBackendRequest({ notificarError: false }));
  const meses = shallowRef<MesPublicadoBts[]>([]);
  const errorMeses = ref('');
  const { filtros, listado, abrirEn } = useTramosFuente('/administracion/bts');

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
  }, 'BTS', releer);

  /** Tras publicar, los datos abren en el último mes cargado. */
  async function releer() {
    abrirEn(cargas.estado.value?.ultimoPeriodo);
    await Promise.all([cargarMeses(), listado.reiniciar()]);
  }

  /** Actualizar conserva el período elegido. */
  async function actualizar() {
    await Promise.all([cargas.actualizar(), cargarMeses()]);
    if (!filtros.anio) abrirEn(cargas.estado.value?.ultimoPeriodo);
    await listado.cargar();
  }

  return { meses, errorMeses, cargas, filtros, listado, actualizar };
}
