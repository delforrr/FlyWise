import { computed, reactive, ref, shallowRef } from 'vue';
import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { useListadoPaginado } from '~/shared/composables/useListadoPaginado';
import { useSolicitudVigente } from '~/shared/composables/useSolicitudVigente';
import { useCargasFuente } from '~/shared/composables/useCargasFuente';
import { createEurocontrolService, type CambiosFuente } from '../services/eurocontrolService';
import type { FiltrosEurocontrol, Fuente, Indicador, Instantanea, ProductoEurocontrol, SinCorrespondencia } from '../types/eurocontrol';
import { mensajeError } from '~/shared/utils/errores';

/**
 * Consulta de indicadores EUROCONTROL, sus instantáneas y la programación de cargas. Cambiar
 * de producto puede dejar respuestas en vuelo: cada listado aplica solo su última lectura.
 */
export function useEurocontrol() {
  // Cada lectura y mutación presenta su propio error: sin toast duplicado.
  const servicio = createEurocontrolService(useBackendRequest({ notificarError: false }));
  const filtros = reactive<FiltrosEurocontrol>({
    producto: 'network', ambito: '', granularidad: 'DY', entidad: '', instantaneaId: '',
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
  const sinCorrespondencia = shallowRef<SinCorrespondencia[]>([]);
  const errorVinculos = ref('');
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

  const cargarResultados = () => Promise.all([listadoInstantaneas.cargar(), listado.cargar()]);

  async function cargarVinculos() {
    errorVinculos.value = '';
    try {
      sinCorrespondencia.value = await servicio.sinCorrespondencia();
    } catch (causa) {
      errorVinculos.value = mensajeError(causa, 'No se pudieron consultar las entidades sin correspondencia');
    }
  }

  const cargas = useCargasFuente({
    estado: servicio.estado,
    ejecuciones: servicio.ejecuciones,
    ejecutar: producto => servicio.importar(producto as ProductoEurocontrol | undefined),
    reintentar: servicio.reintentar,
  }, 'EUROCONTROL', () => Promise.all([cargarResultados(), cargarVinculos()]));

  async function actualizar() {
    await Promise.all([cargas.actualizar(), cargarFuentes(), cargarResultados(), cargarVinculos()]);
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

  /** Si falla, propaga el error y el asistente de configuración queda abierto. */
  async function guardarFuente(producto: ProductoEurocontrol, cambios: Partial<CambiosFuente>) {
    errorFuentes.value = '';
    aviso.value = '';
    try {
      await servicio.guardarFuente(producto, cambios);
    } catch (causa) {
      errorFuentes.value = mensajeError(causa, 'No se pudo guardar la configuración');
      throw causa;
    }
    aviso.value = 'Configuración guardada';
    await Promise.all([cargarFuentes(), cargas.actualizar()]);
  }

  /** El fallo ya queda en el aviso del panel. */
  const alternarPausa = (fuente: Fuente) =>
    guardarFuente(fuente.producto, { pausado: !fuente.pausado }).catch(() => undefined);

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
    alternarPausa,
    cargas,
    sinCorrespondencia,
    errorVinculos,
    guardarFuente,
  };
}
