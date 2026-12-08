import { reactive, ref } from 'vue';
import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { useListadoPaginado } from '~/shared/composables/useListadoPaginado';
import { useSolicitudVigente } from '~/shared/composables/useSolicitudVigente';
import { createVuelosService, type FiltrosOperaciones } from '../services/vuelosService';
import type { DetalleOperacion, Vuelo } from '../types/operaciones';
import type { Periodo } from '~/shared/types/periodo';
import { mensajeError } from '~/shared/utils/errores';

const mensaje = (causa: unknown) => mensajeError(causa, 'No pudimos completar la consulta.');

/** Consulta de operaciones con filtros, paginación y el detalle de una operación elegida. */
export function useOperacionesAdmin(periodoInicial?: Periodo) {
  const servicio = createVuelosService(useBackendRequest());
  const filtros = reactive<FiltrosOperaciones>({
    periodo: periodoInicial ?? new Date().toISOString().slice(0, 7),
    origenId: null,
    destinoId: null,
    aerolineaId: null,
    resultado: 'todos',
    fuente: 'todas',
  });
  const { registros, total, pagina, cargando, error, cargar, irAPagina, reiniciar: buscar } = useListadoPaginado<Vuelo>({
    automatico: false,
    leer: ({ pagina, signal }) => servicio.listar(filtros, pagina, signal),
    mensajeError: mensaje,
  });
  /** Una consulta terminada sin filas ni error se muestra como estado vacío, no como tabla vacía. */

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
    registros, total, pagina, filtros, cargando, error, cargar, buscar, irAPagina, mostrarPeriodo,
    abierta, detalle, cargandoDetalle, errorDetalle, abrir, cerrar,
  };
}
