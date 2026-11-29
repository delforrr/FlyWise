import { refDebounced } from '@vueuse/core';
import { computed, ref, shallowRef, watch, type Ref, type WritableComputedRef } from 'vue';
import { usePaginaPorFiltro } from './usePaginaPorFiltro';
import { useSolicitudVigente } from './useSolicitudVigente';

const ESPERA_BUSQUEDA_MS = 250;

/** Lo que recibe la lectura de una página: el término ya recortado y la señal de la lectura vigente. */
export interface ConsultaPagina {
  pagina: number;
  busqueda: string;
  signal: AbortSignal;
}

export interface OpcionesListado<T> {
  leer: (consulta: ConsultaPagina) => Promise<{ datos: T[]; total: number }>;
  /** Mensaje visible cuando la lectura falla. */
  mensajeError: (causa: unknown) => string;
  /** Filtros además de la búsqueda; en modo automático, cambiarlos vuelve a la página 1. */
  filtros?: () => unknown;
  /**
   * Automático (por defecto): cambiar búsqueda, filtros o página relee solo.
   * Manual: solo releen `cargar`, `irAPagina` y `reiniciar`, p. ej. con un botón "Consultar".
   */
  automatico?: boolean;
  esperaBusquedaMs?: number;
}

/**
 * Listado paginado del backend: página, búsqueda con espera, carga, error y total. Solo la
 * última lectura aplica su respuesta (`useSolicitudVigente`). En modo automático la primera
 * lectura la pide el consumidor con `cargar()`, normalmente al montar.
 */
export function useListadoPaginado<T>(opciones: OpcionesListado<T>) {
  const automatico = opciones.automatico ?? true;
  const registros = shallowRef<T[]>([]);
  const total = ref(0);
  const cargando = ref(false);
  const error = ref('');
  const busqueda = ref('');
  const busquedaAplicada = refDebounced(computed(() => busqueda.value.trim()), opciones.esperaBusquedaMs ?? ESPERA_BUSQUEDA_MS);
  const clave = () => [busquedaAplicada.value, opciones.filtros?.()];
  const pagina: Ref<number> | WritableComputedRef<number> = automatico ? usePaginaPorFiltro(clave) : ref(1);
  const lectura = useSolicitudVigente();

  async function cargar() {
    const signal = lectura.iniciar();
    cargando.value = true;
    error.value = '';
    try {
      const resultado = await opciones.leer({ pagina: pagina.value, busqueda: busquedaAplicada.value, signal });
      if (signal.aborted) return;
      registros.value = resultado.datos;
      total.value = resultado.total;
    } catch (causa: unknown) {
      if (!signal.aborted) error.value = opciones.mensajeError(causa);
    } finally {
      if (!signal.aborted) cargando.value = false;
    }
  }

  /** En modo automático el cambio de página ya relee. */
  async function irAPagina(numero: number) {
    pagina.value = numero;
    if (!automatico) await cargar();
  }

  /** Vuelve a la primera página y relee una sola vez, aunque ya estuviera en ella. */
  async function reiniciar() {
    if (automatico && pagina.value !== 1) {
      pagina.value = 1;
      return;
    }
    pagina.value = 1;
    await cargar();
  }

  // Un solo watch: un filtro nuevo también lleva la página a 1 y ambos cambios producen una lectura.
  if (automatico) watch([() => JSON.stringify(clave()), pagina], () => void cargar());

  return { registros, total, pagina, busqueda, cargando, error, cargar, irAPagina, reiniciar };
}
