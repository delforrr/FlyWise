import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { useCargasFuente } from '~/shared/composables/useCargasFuente';
import { useTramosFuente } from '~/shared/composables/useTramosFuente';
import { createBtsService } from '../services/btsService';

/** Panel BTS: tramos con métricas e historial de cargas. */
export function usePanelBts() {
  const servicio = createBtsService(useBackendRequest({ notificarError: false }));
  const { filtros, listado, abrirEn } = useTramosFuente('/administracion/bts');

  const cargas = useCargasFuente({
    estado: servicio.estado,
    ejecuciones: servicio.cargas,
    reintentar: servicio.reintentar,
  }, 'BTS', releer);

  /** Tras publicar, los datos abren en el último mes cargado. */
  async function releer() {
    abrirEn(cargas.estado.value?.ultimoPeriodo);
    await listado.reiniciar();
  }

  /** Actualizar conserva el período elegido. */
  async function actualizar() {
    await cargas.actualizar();
    if (!filtros.anio) abrirEn(cargas.estado.value?.ultimoPeriodo);
    await listado.cargar();
  }

  return { cargas, filtros, listado, actualizar };
}
