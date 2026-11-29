import { computed, reactive, ref } from 'vue';
import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { useBuscadorAeropuertos } from '~/shared/composables/useBuscadorAeropuertos';
import { createActividadService, LIMITE_ACTIVIDAD, type FiltrosActividad } from '../services/actividadService';
import type { Configuracion, Ejecucion, Identidad, Muestra, Resultado, Revision } from '../types/actividad';

/** La actividad de ANAC se publica por mes cerrado: por defecto se consulta el mes anterior (UTC). */
function mesAnteriorUtc(hoy = new Date()) {
  return new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
}

/** Consulta de movimientos ANAC, su importación, descartes y correspondencias de aeropuertos. */
export function useActividadAnac() {
  const request = useBackendRequest();
  const servicio = createActividadService(request);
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
  const configuracion = ref<Configuracion | null>(null);
  const seleccionadas = ref<Record<string, string>>({});
  const muestras = ref<Muestra[]>([]);
  const ejecucionMuestras = ref<Ejecucion | null>(null);
  const intentoMuestras = ref(1);

  const cargando = ref(false);
  const guardando = ref(false);
  const error = ref('');
  const aviso = ref('');
  const buscador = useBuscadorAeropuertos(request, mensaje => { error.value = mensaje; });
  const totalPaginas = computed(() => Math.max(1, Math.ceil((resultado.value?.total ?? 0) / LIMITE_ACTIVIDAD)));

  // Solo la última lectura aplica su respuesta (las cuatro consultas llegan juntas).
  let versionLectura = 0;
  let versionMuestras = 0;

  async function cargar() {
    const version = ++versionLectura;
    const modo = conectividad.value;
    const mes = filtros.periodo;
    cargando.value = true;
    error.value = '';
    resultado.value = null;
    revisiones.value = [];
    identidades.value = [];
    muestras.value = [];
    ejecucionMuestras.value = null;
    versionMuestras++;
    try {
      const [datos, revisionesMes, trabajos, correspondencias] = await Promise.all([
        servicio.consultar({ ...filtros, periodo: mes }, modo, pagina.value),
        servicio.revisiones(mes),
        servicio.ejecuciones(),
        servicio.correspondencias(mes, paginaIdentidades.value),
      ]);
      if (version !== versionLectura) return;
      resultado.value = datos;
      vistaConectividad.value = modo;
      periodoConsultado.value = mes;
      revisiones.value = revisionesMes;
      ejecuciones.value = trabajos;
      identidades.value = correspondencias;
    } catch {
      if (version === versionLectura) error.value = 'No pudimos consultar la actividad ANAC. Revisá el mes y volvé a intentar.';
    } finally {
      if (version === versionLectura) cargando.value = false;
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

  async function cambiarCorrespondencias(delta: number) {
    paginaIdentidades.value += delta;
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

  const guardarConfiguracion = () => mutar(async () => {
    if (!configuracion.value) return;
    configuracion.value = await servicio.guardarConfiguracion(configuracion.value);
    aviso.value = 'Configuración guardada. La programación usa UTC e importa el mes anterior.';
  }, 'No se pudo guardar la configuración ANAC.');

  /** Sin ejecución importa el mes elegido; con una, la reintenta. */
  const ejecutar = (ejecucionId?: string) => mutar(async () => {
    await (ejecucionId ? servicio.reintentar(ejecucionId) : servicio.importar(filtros.periodo));
    aviso.value = 'Carga encolada. Actualizá para consultar el resultado y los descartes.';
    await cargar();
  }, 'No se pudo solicitar la carga ANAC.');

  const vincular = (codigo: string) => mutar(async () => {
    await servicio.vincular(codigo, seleccionadas.value[codigo]);
    await cargar();
  }, 'No se pudo guardar la correspondencia ANAC.');

  async function verMuestras(ejecucion?: Ejecucion) {
    if (ejecucion) {
      ejecucionMuestras.value = ejecucion;
      intentoMuestras.value = ejecucion.intento;
    }
    if (!ejecucionMuestras.value) return;
    const version = ++versionMuestras;
    error.value = '';
    aviso.value = '';
    muestras.value = [];
    try {
      const filas = await servicio.muestras(ejecucionMuestras.value.id, intentoMuestras.value);
      if (version !== versionMuestras) return;
      muestras.value = filas;
      if (!filas.length) aviso.value = 'Este intento no tiene muestras rechazadas.';
    } catch {
      if (version === versionMuestras) error.value = 'No se pudieron consultar las muestras rechazadas.';
    }
  }

  return {
    filtros, conectividad, pagina, paginaIdentidades, vistaConectividad, periodoConsultado, totalPaginas,
    resultado, revisiones, ejecuciones, identidades, configuracion, seleccionadas, muestras, ejecucionMuestras, intentoMuestras,
    cargando, guardando, error, aviso, buscador,
    cargar, consultar, irAPagina, cambiarCorrespondencias, cargarConfiguracion, guardarConfiguracion, ejecutar, vincular, verMuestras,
  };
}
