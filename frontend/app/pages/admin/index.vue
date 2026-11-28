<script setup lang="ts">
import type {
  ProcesoEtl,
  TriggerSyncOptions,
} from "~/features/etl-monitoring/types/etl";
import CargaVuelosModal from "~/features/vuelos/components/CargaVuelosModal.vue";
import EstadoCargaVuelos from "~/features/vuelos/components/EstadoCargaVuelos.vue";
import { useCargaVuelos } from "~/features/vuelos/composables/useCargaVuelos";
import { useEtlMonitoring } from "~/features/etl-monitoring/composables/useEtlMonitoring";
import EtlPipelineList from "~/features/etl-monitoring/components/EtlPipelineList.vue";
import EtlPipelineDetailModal from "~/features/etl-monitoring/components/EtlPipelineDetailModal.vue";

definePageMeta({
  layout: "admin",
});

useSeoMeta({
  title: "FlyWise — Centro de Ingesta y Monitoreo ETL",
  description:
    "Monitoreo operativo y supervisión de pipelines de ingesta aeronáutica (OurAirports, OpenFlights, BTS TranStats, ANAC).",
});

const {
  pipelines,
  error,
  logs,
  globalMetrics,
  triggerSync,
  pausePipeline,
  resumePipeline,
  retryFailed,
  syncAll,
  pauseAll,
  clearLogs,
  loadSamples,
  refresh,
  isRefreshing,
} = useEtlMonitoring();
const { estadoCarga, cargaActiva, iniciarServicio, consultarCarga, consultando } = useCargaVuelos(() => { void refresh(); });
const servicioCarga = ref<ProcesoEtl>();
const route = useRoute();
const actividad = useTemplateRef<HTMLElement>("actividad");
onMounted(() => {
  let actividadEnfocada = false;
  watchEffect(() => {
    if (route.hash !== "#actividad-reciente") {
      actividadEnfocada = false;
      return;
    }
    if (isRefreshing.value || !actividad.value || actividadEnfocada) return;
    actividadEnfocada = true;
    actividad.value.focus({ preventScroll: true });
    actividad.value.scrollIntoView();
  }, { flush: "post" });
});

const fallidas = computed(() => pipelines.value.filter(pipeline => pipeline.estado === "error"));

// Estado de modales
const isTriggerModalOpen = ref(false);
const activePipelineForTrigger = ref<ProcesoEtl | null>(null);

const isDiscardedModalOpen = ref(false);
const activePipelineForDiscarded = ref<ProcesoEtl | null>(null);

const detailPipelineId = ref<ProcesoEtl["id"]>();
const activePipelineForDetail = computed(() =>
  pipelines.value.find((proceso) => proceso.id === detailPipelineId.value) ?? null,
);

function openTriggerModal(proceso: ProcesoEtl) {
  if (proceso.operacion?.proveedor === "OAG") {
    if (!cargaActiva.value) servicioCarga.value = proceso;
    return;
  }
  activePipelineForTrigger.value = proceso;
  isTriggerModalOpen.value = true;
}

function sincronizarOag(opciones: TriggerSyncOptions) {
  const operacion = servicioCarga.value?.operacion;
  if (!operacion) return;
  servicioCarga.value = undefined;
  void iniciarServicio(opciones, operacion.periodo);
}

function handleConfirmTrigger(options: TriggerSyncOptions) {
  triggerSync(options);
  isTriggerModalOpen.value = false;
}

async function openDiscardedModal(proceso: ProcesoEtl) {
  await loadSamples(proceso);
  activePipelineForDiscarded.value = proceso;
  isDiscardedModalOpen.value = true;
}

function openDetailModal(proceso: ProcesoEtl) {
  detailPipelineId.value = proceso.id;
}

function handleDetailViewDiscarded(proceso: ProcesoEtl) {
  detailPipelineId.value = undefined;
  openDiscardedModal(proceso);
}

function handleDetailTriggerSync(proceso: ProcesoEtl) {
  detailPipelineId.value = undefined;
  openTriggerModal(proceso);
}

function handleRetryDiscarded() {
  if (activePipelineForDiscarded.value) {
    retryFailed(activePipelineForDiscarded.value.id);
    isDiscardedModalOpen.value = false;
  }
}
</script>

<template>
  <div class="space-y-8">
    <UAlert v-if="error" color="error" variant="subtle" title="No se pudo actualizar el monitoreo" :description="error" />
    <EtlHeaderMetrics
      :metricas="globalMetrics"
      @sync-all="syncAll"
      @pause-all="pauseAll"
    />
    <EstadoCargaVuelos v-if="estadoCarga" :estado="estadoCarga" :consultando="consultando" en-monitoreo @consultar="consultarCarga" />
    <CargaVuelosModal v-if="servicioCarga" :servicio="servicioCarga" @cerrar="servicioCarga = undefined" @sincronizar="sincronizarOag" />

    <section id="actividad-reciente" ref="actividad" tabindex="-1" aria-label="Actividad reciente" class="scroll-mt-32">
      <EtlLiveLogFeed :logs="logs" @clear-logs="clearLogs" />
    </section>

    <UAlert
      v-for="pipeline in fallidas"
      :key="pipeline.id"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="pipeline.nombre + ' · Ingesta fallida'"
      :description="pipeline.currentStepMessage"
      :actions="[{ label: 'Reintentar', color: 'neutral', variant: 'outline', onClick: () => retryFailed(pipeline.id) }]"
    />

    <section class="space-y-4">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <h2 class="text-lg font-semibold">Fuentes</h2>
        <UButton
          to="/admin/servicios"
          variant="outline"
          color="primary"
          size="xs"
          icon="i-lucide-settings"
          class="cursor-pointer font-bold shrink-0 self-start sm:self-auto"
        >
          Gestionar fuentes
        </UButton>
      </div>

      <EtlPipelineList
        v-if="!error || pipelines.length"
        :pipelines="pipelines"
        :cargando="isRefreshing && !pipelines.length"
        @trigger-sync="openTriggerModal"
        @pause="pausePipeline"
        @resume="resumePipeline"
        @retry="retryFailed"
        @view-discarded="openDiscardedModal"
        @view-detail="openDetailModal"
      />
    </section>

    <!-- Modales Operativos -->
    <EtlPipelineDetailModal
      :is-open="!!activePipelineForDetail"
      :proceso="activePipelineForDetail"
      @close="detailPipelineId = undefined"
      @trigger-sync="handleDetailTriggerSync"
      @pause="pausePipeline"
      @resume="resumePipeline"
      @view-discarded="handleDetailViewDiscarded"
    />

    <EtlTriggerModal
      :is-open="isTriggerModalOpen"
      :proceso="activePipelineForTrigger"
      @close="isTriggerModalOpen = false"
      @confirm="handleConfirmTrigger"
    />

    <EtlDiscardedModal
      :is-open="isDiscardedModalOpen"
      :proceso="activePipelineForDiscarded"
      @close="isDiscardedModalOpen = false"
      @retry-all="handleRetryDiscarded"
    />
  </div>
</template>
