import { onScopeDispose, ref, watch } from "vue";
import { useBackendRequest } from "~/shared/composables/useBackendRequest";

export interface PaisAdministracion {
  id: string;
  nombre: string;
  codigoIso: string | null;
  cantidadAeropuertos: number;
  cantidadAerolineas: number;
}
interface PaginaPaises {
  datos: PaisAdministracion[];
  total: number;
}

/** Consulta paginada de países; la importación de catálogos es su única entrada. */
export function usePaisesAdministracion(limite = 20) {
  const request = useBackendRequest();
  const paises = ref<PaisAdministracion[]>([]);
  const total = ref(0);
  const pagina = ref(1);
  const busqueda = ref("");
  const cargando = ref(false);
  const error = ref("");
  let lectura: AbortController | undefined;
  onScopeDispose(() => lectura?.abort());

  async function cargar() {
    lectura?.abort();
    const actual = new AbortController();
    lectura = actual;
    cargando.value = true;
    error.value = "";
    try {
      const resultado = await request<PaginaPaises>("/administracion/paises", {
        query: { busqueda: busqueda.value.trim() || undefined, pagina: pagina.value, limite },
        signal: actual.signal,
      });
      if (actual.signal.aborted) return;
      paises.value = resultado.datos;
      total.value = resultado.total;
    } catch {
      if (!actual.signal.aborted) error.value = "No pudimos cargar los países. Intentá nuevamente.";
    } finally {
      if (lectura === actual) cargando.value = false;
    }
  }

  watch(busqueda, (_texto, _anterior, onCleanup) => {
    const timer = setTimeout(() => {
      if (pagina.value === 1) void cargar();
      else pagina.value = 1;
    }, 250);
    onCleanup(() => clearTimeout(timer));
  });
  watch(pagina, () => void cargar());

  return { paises, total, pagina, limite, busqueda, cargando, error, cargar };
}
