import { ref } from 'vue';
import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { useCargasFuente } from '~/shared/composables/useCargasFuente';
import { useTramosFuente } from '~/shared/composables/useTramosFuente';
import type { Periodo } from '~/shared/types/periodo';
import { ultimoMesCerrado } from '~/shared/utils/meses';
import { createAnacBrasilService } from '../services/anacBrasilService';

/** Panel de ANAC Brasil: tramos con métricas, historial y carga de un mes del VRA. */
export function usePanelAnacBrasil() {
  const servicio = createAnacBrasilService(useBackendRequest({ notificarError: false }));
  const { filtros, listado, abrirEn } = useTramosFuente('/administracion/anac-brasil');
  /** ANAC publica cada mes hacia fines del siguiente: por defecto, el anterior al último cerrado. */
  const mes = ref<Periodo>(mesAnterior(ultimoMesCerrado()));

  const cargas = useCargasFuente({
    estado: servicio.estado,
    ejecuciones: servicio.cargas,
    reintentar: servicio.reintentar,
    ejecutar: (periodo?: string) => servicio.ejecutar(periodo ?? mes.value),
  }, 'ANAC Brasil', releer);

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

  return { cargas, filtros, listado, mes, actualizar, cargarMes: () => cargas.ejecutar(mes.value) };
}

function mesAnterior(periodo: Periodo): Periodo {
  const anio = Number(periodo.slice(0, 4));
  const numero = Number(periodo.slice(5, 7));
  return new Date(Date.UTC(anio, numero - 2, 1)).toISOString().slice(0, 7);
}
