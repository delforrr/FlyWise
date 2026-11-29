import { computed, reactive, ref } from 'vue';
import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { useSolicitudVigente } from '~/shared/composables/useSolicitudVigente';
import { createVuelosService, type FiltrosOperaciones } from '../services/vuelosService';
import type { DetalleOperacion, Vuelo } from '../types/operaciones';
import type { Periodo } from '~/types/periodo';

const mensaje = (causa: unknown) => (causa instanceof Error ? causa.message : 'No pudimos completar la consulta.');

/** Consulta de operaciones con filtros, paginación y el detalle de una operación elegida. */
export function useOperacionesAdmin() {
  const servicio = createVuelosService(useBackendRequest());
  const registros = ref<Vuelo[]>([]);
  const total = ref(0);
  const pagina = ref(1);
  const filtros = reactive<FiltrosOperaciones>({
    periodo: new Date().toISOString().slice(0, 7),
    origenId: null,
    destinoId: null,
    aerolineaId: null,
    resultado: 'todos',
    fuente: 'todas',
  });
  const cargando = ref(false);
  const error = ref('');
  /** Una consulta terminada sin filas ni error se muestra como estado vacío, no como tabla vacía. */
  const sinResultados = computed(() => !cargando.value && !error.value && !registros.value.length);

  async function cargar() {
    cargando.value = true;
    error.value = '';
    try {
      const respuesta = await servicio.listar(filtros, pagina.value);
      registros.value = respuesta.datos;
      total.value = respuesta.total;
    } catch (causa) {
      error.value = mensaje(causa);
    } finally {
      cargando.value = false;
    }
  }

  async function buscar() {
    pagina.value = 1;
    await cargar();
  }

  async function irAPagina(numero: number) {
    pagina.value = numero;
    await cargar();
  }

  /** Tras una carga completada se consulta el mes cargado. */
  async function mostrarPeriodo(periodo: Periodo) {
    filtros.periodo = periodo;
    await buscar();
  }

  const abierta = ref<Vuelo | null>(null);
  const detalle = ref<DetalleOperacion | null>(null);
  const cargandoDetalle = ref(false);
  const errorDetalle = ref('');
  const lecturaDetalle = useSolicitudVigente();

  async function abrir(vuelo: Vuelo) {
    const signal = lecturaDetalle.iniciar();
    abierta.value = vuelo;
    detalle.value = null;
    errorDetalle.value = '';
    cargandoDetalle.value = true;
    try {
      const leido = await servicio.detalle(vuelo.id, signal);
      if (!signal.aborted) detalle.value = leido;
    } catch (causa) {
      if (!signal.aborted) errorDetalle.value = mensaje(causa);
    } finally {
      if (!signal.aborted) cargandoDetalle.value = false;
    }
  }

  function cerrar() {
    lecturaDetalle.cancelar();
    abierta.value = null;
    detalle.value = null;
  }

  return {
    registros, total, pagina, filtros, cargando, error, sinResultados, cargar, buscar, irAPagina, mostrarPeriodo,
    abierta, detalle, cargandoDetalle, errorDetalle, abrir, cerrar,
  };
}
