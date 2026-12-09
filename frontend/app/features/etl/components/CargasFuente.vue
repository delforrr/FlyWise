<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import type { MuestraDescartada } from "~/shared/types/ejecucion";
import { formatearFechaHora } from "~/shared/utils/formato";
import { useEtlData } from "../composables/useEtlData";
import { useHistorialServicio } from "../composables/useHistorialServicio";
import type { EjecucionHistorial, ProcesoEtl } from "../types/etl";
import { enCurso, resumenFuente } from "../utils/resumenFuente";
import CargaEnCurso from "./CargaEnCurso.vue";
import EtlDiscardedModal from "./EtlDiscardedModal.vue";
import HistorialServicio from "./HistorialServicio.vue";
import ResumenFuente from "./ResumenFuente.vue";

/** Estado de las cargas de una fuente: resumen, la carga en curso y el historial plegable. */
const props = defineProps<{ proceso: ProcesoEtl }>();
const { trabajos, cargando, error, reintentando, cargar, reintentar, registros, verRegistro } = useHistorialServicio(props.proceso);

const activa = computed(() => trabajos.value.find(enCurso));
const terminadas = computed(() => trabajos.value.filter((trabajo) => !enCurso(trabajo)));
const resumen = computed(() => resumenFuente(props.proceso, trabajos.value));
// Desde Cargas, «Historial» llega con #historial: se abre ya desplegado.
const historialAbierto = ref(useRoute().hash === "#historial");

/** Desde la carga en curso: despliega el historial y lo trae a la vista. */
async function irAlHistorial() {
  historialAbierto.value = true;
  await nextTick();
  document.getElementById("historial")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

const registroAbierto = ref<EjecucionHistorial | null>(null);
async function abrirRegistro(trabajo: EjecucionHistorial) {
  registroAbierto.value = trabajo;
  await verRegistro(trabajo.id);
}

const { loadSamples } = useEtlData();
const toast = useToast();
const descartes = ref<{ proceso: ProcesoEtl; muestras: MuestraDescartada[] } | null>(null);
async function verDescartes(trabajo: EjecucionHistorial) {
  const proceso = { ...props.proceso, latestJobId: trabajo.id, intento: trabajo.intento };
  try {
    descartes.value = { proceso, muestras: await loadSamples(proceso) };
  } catch {
    toast.add({ title: "No se pudieron cargar las filas con errores", color: "error" });
  }
}
</script>

<template>
  <div class="space-y-5">
    <ResumenFuente :datos="resumen" />
    <CargaEnCurso v-if="activa" :trabajo="activa" :eventos="registros[activa.id]" @historial="irAlHistorial" />
    <HistorialServicio
      v-model:abierto="historialAbierto"
      :trabajos="terminadas"
      :cargando="cargando"
      :error="error"
      :reintentando="reintentando"
      @actualizar="cargar"
      @registro="abrirRegistro"
      @descartes="verDescartes"
      @reintentar="reintentar"
    />
    <UModal
      :open="!!registroAbierto"
      :title="registroAbierto ? `Registro de la carga del ${formatearFechaHora(registroAbierto.iniciadoEn)}` : 'Registro'"
      @update:open="(abierto) => { if (!abierto) registroAbierto = null; }"
    >
      <template #body>
        <ol v-if="registroAbierto && registros[registroAbierto.id]?.length" class="space-y-1 text-sm">
          <li v-for="evento in registros[registroAbierto.id]" :key="evento.id" :class="{ 'text-error': evento.nivel === 'error', 'text-warning': evento.nivel === 'warn' }">
            <span class="tabular-nums text-text-muted">{{ formatearFechaHora(evento.creadoEn) }}</span> {{ evento.mensaje }}
          </li>
        </ol>
        <p v-else-if="registroAbierto && registros[registroAbierto.id]" class="text-sm text-text-muted">Esta carga no dejó registro.</p>
        <USkeleton v-else class="h-16 w-full" aria-label="Cargando el registro" />
      </template>
    </UModal>
    <EtlDiscardedModal :is-open="!!descartes" :proceso="descartes?.proceso ?? null" :muestras="descartes?.muestras ?? []" @close="descartes = null" />
  </div>
</template>
