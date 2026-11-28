import { computed, onScopeDispose, ref } from "vue";
import { useBackendRequest } from "~/shared/composables/useBackendRequest";
import type { EtlJobRecord, TriggerSyncOptions } from "~/features/etl-monitoring/types/etl";

export const API_CARGA_VUELOS = "/administracion/cargas-vuelos";

export type SolicitudCargaVuelos = { periodo?: string } & (
  | { alcance: "mensual" }
  | { alcance: "tramo"; origenId: string; destinoId: string }
);

type Ejecucion = { ejecucionId: string; periodo: string };
type Resultado = Pick<EtlJobRecord, "estado" | "filasProcesadas" | "mensajeError">;
export type EstadoCargaVuelos =
  | { fase: "iniciando" }
  | ({ fase: Resultado["estado"]; periodo: string } & Omit<Resultado, "estado">)
  | { fase: "error"; mensajeError: string; periodo?: string };

function mensaje(causa: unknown, fallback: string) {
  const data = (causa as { data?: { message?: unknown } } | null)?.data;
  return typeof data?.message === "string" ? data.message : fallback;
}

export function useCargaVuelos(alCompletar: (periodo: string) => void) {
  const request = useBackendRequest({ notificarError: false });
  const estadoCarga = ref<EstadoCargaVuelos>();
  const consultando = ref(false);
  const vigente = new AbortController();
  const { signal } = vigente;
  let ejecucion: Ejecucion | undefined;
  let timer: ReturnType<typeof setTimeout>;
  const cargaActiva = computed(() => {
    const actual = estadoCarga.value;
    const fase = actual?.fase;
    return fase === "iniciando" || fase === "pending" || fase === "running" ||
      (fase === "error" && !!actual.periodo);
  });

  onScopeDispose(() => {
    vigente.abort();
    clearTimeout(timer);
  });

  async function consultarCarga() {
    if (!ejecucion || signal.aborted || consultando.value) return;
    const { ejecucionId, periodo } = ejecucion;
    consultando.value = true;
    try {
      const { estado, filasProcesadas, mensajeError } = await request<Resultado>(`/etl/ejecuciones/${ejecucionId}`, { signal });
      if (signal.aborted) return;
      estadoCarga.value = { fase: estado, periodo, filasProcesadas, mensajeError };
      if (estado === "pending" || estado === "running") {
        timer = setTimeout(consultarCarga, 2000);
        return;
      }
      ejecucion = undefined;
      if (estado === "completed") alCompletar(periodo);
    } catch (causa) {
      if (!signal.aborted)
        estadoCarga.value = { fase: "error", periodo, mensajeError: mensaje(causa, "No pudimos consultar el estado de la carga.") };
    } finally {
      consultando.value = false;
    }
  }

  async function iniciar(solicitar: () => Promise<Ejecucion>) {
    if (cargaActiva.value) return;
    estadoCarga.value = { fase: "iniciando" };
    try {
      ejecucion = await solicitar();
      if (signal.aborted) return;
      estadoCarga.value = { fase: "pending", periodo: ejecucion.periodo, filasProcesadas: 0, mensajeError: null };
      await consultarCarga();
    } catch (causa) {
      if (!signal.aborted)
        estadoCarga.value = { fase: "error", mensajeError: mensaje(causa, "No pudimos iniciar la carga.") };
    }
  }

  function iniciarCarga(body: SolicitudCargaVuelos) {
    return iniciar(() => request<Ejecucion>(API_CARGA_VUELOS, { method: "POST", body, signal }));
  }

  function iniciarServicio({ procesoId, autorizarCambioFuente }: TriggerSyncOptions, periodo: string) {
    return iniciar(async () => ({
      ...(await request<{ ejecucionId: string }>(`/etl/procesos/${procesoId}/ejecutar`, {
        method: "POST",
        body: autorizarCambioFuente?.length ? { autorizarCambioFuente } : undefined,
        signal,
      })),
      periodo,
    }));
  }

  return { estadoCarga, cargaActiva, iniciarCarga, iniciarServicio, consultarCarga, consultando };
}
