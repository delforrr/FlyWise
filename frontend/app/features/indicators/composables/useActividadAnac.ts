import { computed, reactive, ref } from 'vue';
import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { LIMITE_PAGINA } from '~/shared/services/http';
import { useSolicitudVigente } from '~/shared/composables/useSolicitudVigente';
import { createActividadService, type FiltrosActividad } from '../services/actividadService';
import type { ValorServicio } from '~/features/etl/types/configuracionServicio';
import type { Configuracion, Ejecucion, Identidad, Muestra, Resultado, Revision } from '../types/actividad';

/** La actividad de ANAC se publica por mes cerrado: por defecto se consulta el mes anterior (UTC). */
function mesAnteriorUtc(hoy = new Date()) {
  return new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
}

/** Consulta de movimientos ANAC, su importación, descartes y correspondencias de aeropuertos. */
export function useActividadAnac() {
  // Cada mutación presenta su propio error (`mutar`, o el modal de vínculo): sin toast duplicado.
  const servicio = createActividadService(useBackendRequest({ notificarError: false }));
  const filtros = reactive<FiltrosActividad>({
    periodo: mesAnteriorUtc(),
    aeropuerto: '',
    operador: '',
    clasificacion: '',
    calidad: '',
    movimiento: 'todos',
  });
  const conectividad = ref(false);
  const pagina = ref(1);
  const paginaIdentidades = ref(1);
  /** Modo y mes de la última respuesta; los filtros pueden haber cambiado desde entonces. */
  const vistaConectividad = ref(false);
  const periodoConsultado = ref(filtros.periodo);

  const resultado = ref<Resultado | null>(null);
  const revisiones = ref<Revision[]>([]);
  const ejecuciones = ref<Ejecucion[]>([]);
  const identidades = ref<Identidad[]>([]);
  const totalIdentidades = ref(0);
  const configuracion = ref<Configuracion | null>(null);
  const muestras = ref<Muestra[]>([]);
  const ejecucionMuestras = ref<Ejecucion | null>(null);
  const intentoMuestras = ref(1);

  const cargando = ref(false);
  const guardando = ref(false);
  const error = ref('');
  const aviso = ref('');
  const totalPaginas = computed(() => Math.max(1, Math.ceil((resultado.value?.total ?? 0) / LIMITE_PAGINA)));

  // Solo la última lectura aplica su respuesta (las cuatro consultas llegan juntas).
  const lectura = useSolicitudVigente();
  const lecturaMuestras = useSolicitudVigente();

  async function cargar() {
    const signal = lectura.iniciar();
    const modo = conectividad.value;
    const mes = filtros.periodo;
    cargando.value = true;
    error.value = '';
    resultado.value = null;
    revisiones.value = [];
    identidades.value = [];
    totalIdentidades.value = 0;
    muestras.value = [];
    ejecucionMuestras.value = null;
    lecturaMuestras.cancelar();
    try {
      const [datos, revisionesMes, trabajos, correspondencias] = await Promise.all([
        servicio.consultar({ ...filtros, periodo: mes }, modo, pagina.value, signal),
        servicio.revisiones(mes, signal),
        servicio.ejecuciones(signal),
        servicio.correspondencias(mes, paginaIdentidades.value, signal),
      ]);
      if (signal.aborted) return;
      resultado.value = datos;
      vistaConectividad.value = modo;
      periodoConsultado.value = mes;
      revisiones.value = revisionesMes;
      ejecuciones.value = trabajos;
      identidades.value = correspondencias.datos;
      totalIdentidades.value = correspondencias.total;
    } catch {
      if (!signal.aborted) error.value = 'No pudimos consultar la actividad ANAC. Revisá el mes y volvé a intentar.';
    } finally {
      if (!signal.aborted) cargando.value = false;
    }
  }

  async function consultar() {
    pagina.value = 1;
    paginaIdentidades.value = 1;
    await cargar();
  }

  async function irAPagina(numero: number) {
    pagina.value = numero;
    await cargar();
  }

  async function irACorrespondencias(numero: number) {
    paginaIdentidades.value = numero;
    await cargar();
  }

  /** Mutación con aviso de éxito y mensaje propio si falla. */
  async function mutar(accion: () => Promise<void>, fallo: string) {
    guardando.value = true;
    error.value = '';
    aviso.value = '';
    try {
      await accion();
    } catch {
      error.value = fallo;
    } finally {
      guardando.value = false;
    }
  }

  async function cargarConfiguracion() {
    try {
      configuracion.value = await servicio.configuracion();
    } catch {
      error.value = 'No se pudo consultar la configuración ANAC.';
    }
  }

  /** Si falla, presenta el error y lo propaga para que el asistente de configuración quede abierto. */
  async function guardarConfiguracion({ nombre, parametros, expresionCron, zonaHoraria, pausado }: ValorServicio) {
    guardando.value = true;
    error.value = '';
    aviso.value = '';
    try {
      configuracion.value = await servicio.guardarConfiguracion({
        nombre, expresionCron, zonaHoraria, pausado, fichaUrl: (parametros as { fichaUrl: string }).fichaUrl.trim(),
      });
      aviso.value = 'Configuración guardada. La programación importa el mes anterior.';
    } catch (causa) {
      error.value = 'No se pudo guardar la configuración ANAC.';
      throw causa;
    } finally {
      guardando.value = false;
    }
  }

  /** Sin ejecución importa el mes elegido; con una, la reintenta. */
  const ejecutar = (ejecucionId?: string) => mutar(async () => {
    await (ejecucionId ? servicio.reintentar(ejecucionId) : servicio.importar(filtros.periodo));
    aviso.value = 'Carga encolada. Actualizá para consultar el resultado y los descartes.';
    await cargar();
  }, 'No se pudo solicitar la carga ANAC.');

  /** Si falla, propaga el error para que lo presente el modal de vínculo. */
  async function vincular(identidad: Identidad, aeropuertoId: string) {
    await servicio.vincular(identidad.codigo, aeropuertoId);
    aviso.value = `${identidad.codigo} quedó vinculado. Reimportá el mes para aplicar la correspondencia.`;
    await cargar();
  }

  async function verMuestras(ejecucion?: Ejecucion) {
    if (ejecucion) {
      ejecucionMuestras.value = ejecucion;
      intentoMuestras.value = ejecucion.intento;
    }
    if (!ejecucionMuestras.value) return;
    const signal = lecturaMuestras.iniciar();
    error.value = '';
    aviso.value = '';
    muestras.value = [];
    try {
      const filas = await servicio.muestras(ejecucionMuestras.value.id, intentoMuestras.value, signal);
      if (signal.aborted) return;
      muestras.value = filas;
      if (!filas.length) aviso.value = 'Este intento no tiene muestras rechazadas.';
    } catch {
      if (!signal.aborted) error.value = 'No se pudieron consultar las muestras rechazadas.';
    }
  }

  return {
    filtros, conectividad, pagina, paginaIdentidades, vistaConectividad, periodoConsultado, totalPaginas,
    resultado, revisiones, ejecuciones, identidades, totalIdentidades, configuracion, muestras, ejecucionMuestras, intentoMuestras,
    cargando, guardando, error, aviso,
    cargar, consultar, irAPagina, irACorrespondencias, cargarConfiguracion, guardarConfiguracion, ejecutar, vincular, verMuestras,
  };
}
