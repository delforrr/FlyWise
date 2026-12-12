import { computed, reactive, ref, shallowRef } from 'vue';
import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { useCargasFuente } from '~/shared/composables/useCargasFuente';
import { useListadoPaginado } from '~/shared/composables/useListadoPaginado';
import { useSolicitudVigente } from '~/shared/composables/useSolicitudVigente';
import type { ValorServicio } from '~/shared/types/configuracionServicio';
import type { CargaFuente } from '~/shared/types/fuente';
import { mensajeError } from '~/shared/utils/errores';
import { createActividadService, type FiltrosActividad } from '../services/actividadService';
import type { Configuracion, EstadoVinculo, Identidad, Muestra, Opciones, Resultado } from '../types/actividad';
import { mesAImportar } from '../utils/presentacionActividad';

/** Datos publicados, cargas, descartes y correspondencias de aeropuertos de ANAC. */
export function useActividadAnac() {
  // Cada mutación presenta su propio error: sin toast duplicado.
  const servicio = createActividadService(useBackendRequest({ notificarError: false }));
  const filtros = reactive<FiltrosActividad>({
    periodo: '', aeropuerto: '', operador: '', clasificacion: '', calidad: '', movimiento: 'todos',
  });
  const conectividad = ref(false);
  const opciones = shallowRef<Opciones>({ meses: [], clasificaciones: [], calidades: [] });
  const resultado = shallowRef<Resultado | null>(null);
  /** Modo de la última respuesta; el filtro puede haber cambiado desde entonces. */
  const vistaConectividad = ref(false);
  const pagina = ref(1);
  const cargandoDatos = ref(true);
  const errorDatos = ref('');
  const lectura = useSolicitudVigente();

  const configuracion = shallowRef<Configuracion | null>(null);
  const muestras = shallowRef<Muestra[] | null>(null);
  const cargaMuestras = shallowRef<CargaFuente | null>(null);
  const intentoMuestras = ref(1);
  const lecturaMuestras = useSolicitudVigente();

  const estadoVinculo = ref<EstadoVinculo>('pendiente');
  const identidades = useListadoPaginado<Identidad>({
    automatico: false,
    leer: ({ pagina: numero, signal }) => (filtros.periodo
      ? servicio.correspondencias(filtros.periodo, estadoVinculo.value, numero, signal)
      : Promise.resolve({ datos: [], total: 0, pagina: 1, limite: 20 })),
    mensajeError: causa => mensajeError(causa, 'No se pudieron consultar las correspondencias'),
  });

  async function consultar(numero = 1) {
    const signal = lectura.iniciar();
    pagina.value = numero;
    cargandoDatos.value = true;
    errorDatos.value = '';
    const modo = conectividad.value;
    try {
      const nuevas = await servicio.opciones(filtros.periodo, signal);
      if (signal.aborted) return;
      opciones.value = nuevas;
      filtros.periodo ||= nuevas.meses[0] ?? '';
      const datos = filtros.periodo ? await servicio.consultar({ ...filtros }, modo, numero, signal) : null;
      if (signal.aborted) return;
      resultado.value = datos;
      vistaConectividad.value = modo;
    } catch (causa) {
      if (signal.aborted) return;
      resultado.value = null;
      errorDatos.value = mensajeError(causa, 'No pudimos consultar la actividad ANAC');
    } finally {
      if (!signal.aborted) cargandoDatos.value = false;
    }
  }

  /** Tras publicar un mes, los datos abren en el último publicado. */
  async function releer() {
    filtros.periodo = '';
    await consultar();
    await identidades.reiniciar();
  }

  const cargas = useCargasFuente({
    estado: servicio.estado,
    ejecuciones: servicio.ejecuciones,
    ejecutar: periodo => servicio.importar(periodo!),
    reintentar: servicio.reintentar,
  }, 'ANAC', releer);

  const mesPropuesto = computed(() => mesAImportar(cargas.estado.value?.ultimoPeriodo ?? null));

  async function cargarConfiguracion() {
    try {
      configuracion.value = await servicio.configuracion();
    } catch (causa) {
      cargas.error.value = mensajeError(causa, 'No se pudo consultar la configuración ANAC');
    }
  }

  /** Si falla, propaga el error para que el asistente quede abierto. */
  async function guardarConfiguracion({ nombre, parametros, expresionCron, zonaHoraria, pausado }: ValorServicio) {
    try {
      configuracion.value = await servicio.guardarConfiguracion({
        nombre, expresionCron, zonaHoraria, pausado, fichaUrl: (parametros as { fichaUrl: string }).fichaUrl.trim(),
      });
    } catch (causa) {
      cargas.error.value = mensajeError(causa, 'No se pudo guardar la configuración ANAC');
      throw causa;
    }
    await cargas.actualizar();
  }

  async function verMuestras(carga = cargaMuestras.value) {
    if (!carga) return;
    if (carga.id !== cargaMuestras.value?.id) {
      cargaMuestras.value = carga;
      intentoMuestras.value = carga.intento;
    }
    const signal = lecturaMuestras.iniciar();
    muestras.value = null;
    try {
      const filas = await servicio.muestras(carga.id, intentoMuestras.value, signal);
      if (!signal.aborted) muestras.value = filas;
    } catch (causa) {
      if (!signal.aborted) cargas.error.value = mensajeError(causa, 'No se pudieron consultar las muestras rechazadas');
    }
  }

  /** Si falla, propaga el error para que lo presente el modal de vínculo. */
  async function vincular(identidad: Identidad, aeropuertoId: string) {
    await servicio.vincular(identidad.codigo, aeropuertoId);
    await identidades.cargar();
  }

  /** Rechaza o restaura un código; la lista vuelve a la primera página. */
  async function cambiarRechazo(identidad: Identidad, rechazado: boolean) {
    await servicio.cambiarRechazo(identidad.codigo, rechazado);
    await identidades.reiniciar();
  }

  /** Rechaza los códigos pendientes del mes elegido, no solo los de la página. */
  async function rechazarTodo() {
    const { rechazadas } = await servicio.rechazarTodo(filtros.periodo);
    await identidades.reiniciar();
    return rechazadas;
  }

  async function iniciar() {
    await Promise.all([cargas.actualizar(), consultar(), cargarConfiguracion()]);
    await identidades.reiniciar();
  }

  return {
    filtros, conectividad, opciones, resultado, vistaConectividad, pagina, cargandoDatos, errorDatos, consultar,
    cargas, mesPropuesto, configuracion, guardarConfiguracion,
    muestras, cargaMuestras, intentoMuestras, verMuestras,
    estadoVinculo, identidades, vincular, cambiarRechazo, rechazarTodo, iniciar,
  };
}
