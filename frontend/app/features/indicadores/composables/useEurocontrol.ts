import { computed, reactive, ref } from 'vue';
import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { createEurocontrolService, type AccionFuente } from '../services/eurocontrolService';
import type { FiltrosEurocontrol, Fuente, Indicador, Instantanea } from '../types/eurocontrol';

const mensaje = (causa: unknown, alternativo: string) => (causa instanceof Error ? causa.message : alternativo);

/**
 * Turno de una lectura: cambiar de producto puede dejar respuestas en vuelo, y solo la
 * última de cada tipo aplica la suya.
 */
function turnos() {
  let actual = 0;
  return { tomar: () => ++actual, vigente: (turno: number) => turno === actual };
}

/** Consulta de indicadores EUROCONTROL, sus instantáneas y la programación de cargas. */
export function useEurocontrol() {
  const servicio = createEurocontrolService(useBackendRequest());
  const filtros = reactive<FiltrosEurocontrol>({
    producto: 'network', ambito: '', granularidad: 'DY', mes: '', entidad: '', instantaneaId: '',
  });
  const pagina = ref(1);
  const indicadores = ref<Indicador[]>([]);
  const total = ref(0);
  const fuentes = ref<Fuente[]>([]);
  const instantaneas = ref<Instantanea[]>([]);
  const paginaInstantaneas = ref(1);
  const totalInstantaneas = ref(0);
  const cargando = ref(false);
  const cargandoInstantaneas = ref(false);
  const error = ref('');
  const aviso = ref('');
  const lecturaIndicadores = turnos();
  const lecturaInstantaneas = turnos();
  const lecturaFuentes = turnos();

  /** La instantánea elegida se conserva aunque no esté en la página de instantáneas visible. */
  const opcionesInstantaneas = computed(() => [
    { label: 'Última completa', value: 'ultima' },
    ...(filtros.instantaneaId && !instantaneas.value.some(fila => fila.id === filtros.instantaneaId)
      ? [{ label: 'Instantánea seleccionada', value: filtros.instantaneaId }] : []),
    ...instantaneas.value.map(fila => ({ label: fila.actualizadoEn, value: fila.id })),
  ]);

  async function cargarIndicadores() {
    const turno = lecturaIndicadores.tomar();
    cargando.value = true;
    error.value = '';
    try {
      const resultado = await servicio.indicadores(filtros, pagina.value);
      if (!lecturaIndicadores.vigente(turno)) return;
      indicadores.value = resultado.datos;
      total.value = resultado.total;
    } catch (causa) {
      if (lecturaIndicadores.vigente(turno)) error.value = mensaje(causa, 'No se pudieron consultar los indicadores');
    } finally {
      if (lecturaIndicadores.vigente(turno)) cargando.value = false;
    }
  }

  async function consultar() {
    pagina.value = 1;
    await cargarIndicadores();
  }

  async function irAPagina(numero: number) {
    pagina.value = numero;
    await cargarIndicadores();
  }

  async function cargarFuentes() {
    const turno = lecturaFuentes.tomar();
    try {
      const resultado = await servicio.fuentes();
      if (lecturaFuentes.vigente(turno)) fuentes.value = resultado;
    } catch (causa) {
      if (lecturaFuentes.vigente(turno)) error.value = mensaje(causa, 'No se pudo consultar la programación');
    }
  }

  async function cargarInstantaneas(numero: number) {
    const turno = lecturaInstantaneas.tomar();
    cargandoInstantaneas.value = true;
    try {
      const resultado = await servicio.instantaneas(filtros.producto, numero);
      if (!lecturaInstantaneas.vigente(turno)) return;
      instantaneas.value = resultado.datos;
      totalInstantaneas.value = resultado.total;
      paginaInstantaneas.value = numero;
    } catch (causa) {
      if (lecturaInstantaneas.vigente(turno)) error.value = mensaje(causa, 'No se pudieron consultar las instantáneas');
    } finally {
      if (lecturaInstantaneas.vigente(turno)) cargandoInstantaneas.value = false;
    }
  }

  async function actualizar() {
    await Promise.all([cargarFuentes(), cargarInstantaneas(paginaInstantaneas.value), cargarIndicadores()]);
  }

  /** Cada producto tiene sus ámbitos, entidades e instantáneas: cambiarlo reinicia la consulta. */
  async function cambiarProducto() {
    Object.assign(filtros, { ambito: '', entidad: '', instantaneaId: '' });
    if (filtros.producto === 'network' && filtros.granularidad === 'Y2D') filtros.granularidad = 'DY';
    instantaneas.value = [];
    totalInstantaneas.value = 0;
    indicadores.value = [];
    total.value = 0;
    pagina.value = 1;
    paginaInstantaneas.value = 1;
    await Promise.all([cargarInstantaneas(1), cargarIndicadores()]);
  }

  async function accionFuente(fuente: Fuente, accion: AccionFuente) {
    error.value = '';
    aviso.value = '';
    try {
      await servicio.accion(fuente, accion);
      aviso.value = accion === 'pausar' ? 'Programación actualizada' : 'Ejecución encolada. Actualiza para consultar su resultado.';
      await actualizar();
    } catch (causa) {
      error.value = mensaje(causa, 'No se pudo completar la acción');
    }
  }

  return {
    filtros, pagina, indicadores, total, fuentes, instantaneas, paginaInstantaneas, totalInstantaneas, opcionesInstantaneas,
    cargando, cargandoInstantaneas, error, aviso,
    consultar, irAPagina, cargarInstantaneas, actualizar, cambiarProducto, accionFuente,
  };
}
