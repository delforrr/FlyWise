import { computed, ref } from "vue";
import { useBackendRequest } from "~/shared/composables/useBackendRequest";
import { useSolicitudVigente } from "~/shared/composables/useSolicitudVigente";
import { useSondeo } from "~/shared/composables/useSondeo";
import { mensajeBackend } from "~/shared/services/http";
import type { Periodo } from "~/shared/types/periodo";
import {
  createVuelosService,
  type EjecucionCarga as Ejecucion,
  type OpcionesCargaVuelos,
  type ResultadoEjecucion as Resultado,
  type SolicitudCargaVuelos,
} from "../services/vuelosService";

export type { SolicitudCargaVuelos };

/** Intervalo de consulta del estado de una carga en curso. */
const CONSULTA_ESTADO_MS = 2000;
export type EstadoCargaVuelos =
  | { fase: "iniciando" }
  | ({ fase: Resultado["estado"]; periodo: Periodo } & Omit<Resultado, "estado">)
  | { fase: "error"; mensajeError: string; periodo?: Periodo };

export function useCargaVuelos(alCompletar: (periodo: Periodo) => void) {
  const servicio = createVuelosService(useBackendRequest({ notificarError: false }));
  const estadoCarga = ref<EstadoCargaVuelos>();
  let ejecucion: Ejecucion | undefined;
  const cargaActiva = computed(() => {
    const actual = estadoCarga.value;
    const fase = actual?.fase;
    return fase === "iniciando" || fase === "pending" || fase === "running" ||
      (fase === "error" && !!actual?.periodo);
  });

  /** Consulta el estado de la ejecución en curso hasta que termina o falla la consulta. */
  const { ejecutar: consultarCarga, consultando, signal } = useSondeo(async (signal) => {
    if (!ejecucion) return false;
    const { ejecucionId, periodo } = ejecucion;
    try {
      const { estado, filasProcesadas, mensajeError } = await servicio.estadoEjecucion(ejecucionId, signal);
      if (signal.aborted) return false;
      estadoCarga.value = { fase: estado, periodo, filasProcesadas, mensajeError };
      if (estado === "pending" || estado === "running") return true;
      ejecucion = undefined;
      if (estado === "completed") alCompletar(periodo);
    } catch (causa) {
      if (!signal.aborted)
        estadoCarga.value = { fase: "error", periodo, mensajeError: mensajeBackend(causa) ?? "No pudimos consultar el estado de la carga." };
    }
    return false;
  }, CONSULTA_ESTADO_MS);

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
        estadoCarga.value = { fase: "error", mensajeError: mensajeBackend(causa) ?? "No pudimos iniciar la carga." };
    }
  }

  function iniciarCarga(body: SolicitudCargaVuelos) {
    return iniciar(() => servicio.iniciarCarga(body, signal));
  }

  return { estadoCarga, cargaActiva, iniciarCarga, consultarCarga, consultando };
}

/** Opciones de la carga manual (último mes cerrado y cobertura); se piden al abrir el formulario. */
export function useOpcionesCargaVuelos() {
  const servicio = createVuelosService(useBackendRequest({ notificarError: false }));
  const opciones = ref<OpcionesCargaVuelos>();
  const error = ref("");
  const lectura = useSolicitudVigente();

  async function cargarOpciones() {
    const signal = lectura.iniciar();
    try {
      const leidas = await servicio.opcionesCarga(signal);
      if (!signal.aborted) opciones.value = leidas;
    } catch {
      if (!signal.aborted) error.value = "No pudimos consultar las opciones de carga.";
    }
  }
  return { opciones, error, cargarOpciones };
}
