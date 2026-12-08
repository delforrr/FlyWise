import { computed, reactive, ref, shallowRef } from 'vue';
import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { useCargasFuente } from '~/shared/composables/useCargasFuente';
import { useListadoPaginado } from '~/shared/composables/useListadoPaginado';
import { mensajeError } from '~/shared/utils/errores';
import { createCargasVuelosService, type SolicitudCargaVuelos } from '~/shared/services/cargasVuelos';
import { createOagService } from '../services/oagService';
import type { CampaniaOag, CodigoSinReconocer, FiltrosOag, PuntualidadTramo } from '../types/oag';

/** Panel OAG: cada lectura y acción presenta su propio error (`notificarError: false`). */
export function useOag() {
  const servicio = createOagService(useBackendRequest({ notificarError: false }));
  const filtros = reactive<FiltrosOag>({ periodo: '', origenId: null, destinoId: null, aerolineaId: null });
  const listado = useListadoPaginado<PuntualidadTramo>({
    automatico: false,
    leer: ({ pagina, signal }) => (filtros.periodo
      ? servicio.puntualidad(filtros, pagina, signal)
      : Promise.resolve({ datos: [], total: 0, pagina: 1, limite: 20 })),
    mensajeError: causa => mensajeError(causa, 'No se pudo consultar la puntualidad'),
  });
  const sinReconocer = shallowRef<CodigoSinReconocer[]>([]);
  const errorVinculos = ref('');

  async function cargarVinculos() {
    errorVinculos.value = '';
    try {
      sinReconocer.value = await servicio.sinReconocer();
    } catch (causa) {
      errorVinculos.value = mensajeError(causa, 'No se pudieron consultar los códigos sin reconocer');
    }
  }

  const campania = shallowRef<CampaniaOag | null>(null);
  /** El resumen es informativo: si no se puede leer, el panel sigue sin él. */
  async function cargarCampania() {
    campania.value = await servicio.campania().catch(() => null);
  }

  /** Tras publicar, los datos abren en el último mes cargado. */
  async function releer() {
    filtros.periodo = cargas.estado.value?.ultimoPeriodo ?? '';
    await Promise.all([listado.reiniciar(), cargarVinculos(), cargarCampania()]);
  }

  const cargas = useCargasFuente({
    estado: servicio.estado,
    ejecuciones: servicio.ejecuciones,
    ejecutar: () => servicio.ejecutar(),
    reintentar: servicio.reintentar,
  }, 'OAG', releer);

  /** Qué impide ejecutar ahora; null si se puede. La cuota no bloquea: solo demora la carga. */
  const bloqueo = computed(() => {
    const estado = cargas.estado.value;
    if (!estado) return null;
    if (estado.credencial === false) return 'OAG no tiene credencial configurada (OAG_SUBSCRIPTION_KEY). Configurala en el servidor para ejecutar cargas.';
    if (estado.pausado) return 'El servicio OAG está pausado. Reanudalo en Servicios para ejecutar cargas.';
    return null;
  });

  /** Carga puntual de un tramo, aparte de los configurados en el servicio. */
  const vuelos = createCargasVuelosService(useBackendRequest({ notificarError: false }));
  const cargarTramo = (solicitud: SolicitudCargaVuelos) => cargas.pedir(() => vuelos.iniciar(solicitud));

  async function detener(ejecucionId: string) {
    cargas.error.value = '';
    try {
      await servicio.detener(ejecucionId);
      await cargas.actualizar();
    } catch (causa) {
      cargas.error.value = mensajeError(causa, 'No se pudo detener la carga OAG');
    }
  }

  async function iniciar() {
    await cargas.actualizar();
    await releer();
  }

  /** Actualizar conserva el mes elegido. */
  async function actualizar() {
    await cargas.actualizar();
    filtros.periodo ||= cargas.estado.value?.ultimoPeriodo ?? '';
    await Promise.all([listado.cargar(), cargarVinculos(), cargarCampania()]);
  }

  return { filtros, listado, cargas, bloqueo, sinReconocer, errorVinculos, campania, iniciar, actualizar, cargarTramo, detener };
}
