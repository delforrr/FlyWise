import { computed, reactive, ref } from 'vue';
import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { useListadoPaginado } from '~/shared/composables/useListadoPaginado';
import { useSolicitudVigente } from '~/shared/composables/useSolicitudVigente';
import { createEurocontrolService, type AccionFuente, type CambiosFuente } from '../services/eurocontrolService';
import type { FiltrosEurocontrol, Fuente, Indicador, Instantanea, ProductoEurocontrol } from '../types/eurocontrol';
import { mensajeError } from '~/shared/utils/errores';

/**
 * Consulta de indicadores EUROCONTROL, sus instantáneas y la programación de cargas. Cambiar
 * de producto puede dejar respuestas en vuelo: cada listado aplica solo su última lectura.
 */
export function useEurocontrol() {
  const servicio = createEurocontrolService(useBackendRequest());
  const filtros = reactive<FiltrosEurocontrol>({
    producto: 'network', ambito: '', granularidad: 'DY', mes: '', entidad: '', instantaneaId: '',
  });
  const listado = useListadoPaginado<Indicador>({
    automatico: false,
    leer: ({ pagina, signal }) => servicio.indicadores(filtros, pagina, signal),
    mensajeError: causa => mensajeError(causa, 'No se pudieron consultar los indicadores'),
  });
  const listadoInstantaneas = useListadoPaginado<Instantanea>({
    automatico: false,
    leer: ({ pagina, signal }) => servicio.instantaneas(filtros.producto, pagina, signal),
    mensajeError: causa => mensajeError(causa, 'No se pudieron consultar las instantáneas'),
  });
  const { registros: instantaneas } = listadoInstantaneas;
  const fuentes = ref<Fuente[]>([]);
  const errorFuentes = ref('');
  const aviso = ref('');
  const lecturaFuentes = useSolicitudVigente();
  /** Un solo aviso de error para el panel: el de la última lectura o acción que falló. */
  const error = computed(() => listado.error.value || listadoInstantaneas.error.value || errorFuentes.value);

  /** La instantánea elegida se conserva aunque no esté en la página de instantáneas visible. */
  const opcionesInstantaneas = computed(() => [
    { label: 'Última completa', value: 'ultima' },
    ...(filtros.instantaneaId && !instantaneas.value.some(fila => fila.id === filtros.instantaneaId)
      ? [{ label: 'Instantánea seleccionada', value: filtros.instantaneaId }] : []),
    ...instantaneas.value.map(fila => ({ label: fila.actualizadoEn, value: fila.id })),
  ]);

  async function cargarFuentes() {
    const signal = lecturaFuentes.iniciar();
    errorFuentes.value = '';
    try {
      const resultado = await servicio.fuentes();
      if (!signal.aborted) fuentes.value = resultado;
    } catch (causa) {
      if (!signal.aborted) errorFuentes.value = mensajeError(causa, 'No se pudo consultar la programación');
    }
  }

  async function actualizar() {
    await Promise.all([cargarFuentes(), listadoInstantaneas.cargar(), listado.cargar()]);
  }

  /** Cada producto tiene sus ámbitos, entidades e instantáneas: cambiarlo reinicia la consulta. */
  async function cambiarProducto() {
    Object.assign(filtros, { ambito: '', entidad: '', instantaneaId: '' });
    if (filtros.producto === 'network' && filtros.granularidad === 'Y2D') filtros.granularidad = 'DY';
    instantaneas.value = [];
    listadoInstantaneas.total.value = 0;
    listado.registros.value = [];
    listado.total.value = 0;
    await Promise.all([listadoInstantaneas.reiniciar(), listado.reiniciar()]);
  }

  async function accionFuente(fuente: Fuente, accion: AccionFuente) {
    errorFuentes.value = '';
    aviso.value = '';
    try {
      await servicio.accion(fuente, accion);
      aviso.value = accion === 'pausar' ? 'Programación actualizada' : 'Ejecución encolada. Actualiza para consultar su resultado.';
      await actualizar();
    } catch (causa) {
      errorFuentes.value = mensajeError(causa, 'No se pudo completar la acción');
    }
  }

  /** Si falla, propaga el error y el asistente de configuración queda abierto. */
  async function guardarFuente(producto: ProductoEurocontrol, cambios: CambiosFuente) {
    errorFuentes.value = '';
    aviso.value = '';
    try {
      await servicio.guardarFuente(producto, cambios);
    } catch (causa) {
      errorFuentes.value = mensajeError(causa, 'No se pudo guardar la configuración');
      throw causa;
    }
    aviso.value = 'Configuración guardada';
    await cargarFuentes();
  }

  return {
    filtros,
    pagina: listado.pagina,
    indicadores: listado.registros,
    total: listado.total,
    cargando: listado.cargando,
    fuentes,
    instantaneas,
    paginaInstantaneas: listadoInstantaneas.pagina,
    totalInstantaneas: listadoInstantaneas.total,
    cargandoInstantaneas: listadoInstantaneas.cargando,
    opcionesInstantaneas,
    error,
    aviso,
    consultar: listado.reiniciar,
    irAPagina: listado.irAPagina,
    cargarInstantaneas: listadoInstantaneas.irAPagina,
    actualizar,
    cambiarProducto,
    accionFuente,
    guardarFuente,
  };
}
