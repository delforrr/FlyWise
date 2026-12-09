<script setup lang="ts">
import type { ProcesoEtl, TargetEntity } from "~/features/etl/types/etl";
import type { MuestraDescartada } from "~/shared/types/ejecucion";
import type { AccionFuente } from "~/features/etl/utils/accionFuente";
import { useServiciosPagina } from "~/features/etl/composables/useServiciosPagina";
import { useEtlMonitoring } from "~/features/etl/composables/useEtlMonitoring";
import { useMetricasSistema } from "~/features/etl/composables/useMetricasSistema";
import { formatearFechaHora } from "~/shared/utils/formato";
import EtlServiceManagementHeader from "~/features/etl/components/EtlServiceManagementHeader.vue";
import EtlPuestaEnMarcha from "~/features/etl/components/EtlPuestaEnMarcha.vue";
import EtlPipelineList from "~/features/etl/components/EtlPipelineList.vue";
import EtlPipelineDetailModal from "~/features/etl/components/EtlPipelineDetailModal.vue";
import EtlDiscardedModal from "~/features/etl/components/EtlDiscardedModal.vue";
import EtlPipelineWizardModal from "~/features/etl/components/EtlPipelineWizardModal.vue";
import EtlTriggerModal from "~/features/etl/components/EtlTriggerModal.vue";
import EtlCategoriaServicio from "~/features/etl/components/EtlCategoriaServicio.vue";
import EtlOperationsModal from "~/features/etl/components/EtlOperationsModal.vue";
import EtlServiceHistoryModal from "~/features/etl/components/EtlServiceHistoryModal.vue";
import SourceIdentities from "~/features/catalog/components/SourceIdentities.vue";

definePageMeta({
  layout: "admin",
});

useSeoMeta({
  title: "FlyWise — Cargas",
  description: "De dónde salen los datos de FlyWise, cómo fue cada carga y qué necesita atención.",
});

const {
  serviceStats, catalogosPausados, handleResumeAll, pipelineToDuplicate, isDuplicateModalOpen, handleOpenDuplicate, handleConfirmDuplicate,
  isWizardModalOpen, pipelineToEdit, editarOperacion, servicioHistorial, ejecutando, conflictoActivo,
  isDeleteModalOpen, pipelineToDelete, eliminando, isPauseModalOpen, pipelineToPause, isTriggerModalOpen, pipelineForTrigger,
  handleSyncAll, handlePauseAll, handleOpenCreate, handleOpenOperation, handleOpenEdit, handleOpenDelete,
  handleToggleStatus, handleConfirmPause, handleOpenTrigger, handleSavePipeline, handleConfirmDelete, handleConfirmTrigger,
  cargado, errorCarga, reintentarCarga,
} = useServiciosPagina();
const { pipelines, loadSamples, iniciarCatalogo, globalMetrics } = useEtlMonitoring();

const proxima = computed(() => {
  const programadas = pipelines.value.filter((p) => !p.pausado && !Number.isNaN(Date.parse(p.nextScheduledSync)));
  const primera = programadas.sort((a, b) => Date.parse(a.nextScheduledSync) - Date.parse(b.nextScheduledSync))[0];
  return primera && `${primera.nombre}, ${formatearFechaHora(primera.nextScheduledSync)}`;
});

const metricasSistema = useMetricasSistema();
onMounted(() => void metricasSistema.cargar());
// Una carga que termina puede haber completado un paso de la puesta en marcha.
watch(() => globalMetrics.value.lastGlobalSync, () => void metricasSistema.cargar());

const catalogosCargando = computed(() => pipelines.value.flatMap((p) => (p.estado === "running" && p.entidadDestino ? [p.entidadDestino] : [])));
const iniciando = ref<TargetEntity>();
async function iniciarPaso(entidad: TargetEntity) {
  iniciando.value = entidad;
  // El fallo ya lo informa useBackendRequest.
  await iniciarCatalogo(entidad).catch(() => undefined);
  iniciando.value = undefined;
}

const procesoDescartes = ref<ProcesoEtl | null>(null);
const muestrasDescartes = ref<MuestraDescartada[]>([]);
const detalleId = ref<ProcesoEtl["id"]>();
const procesoDetalle = computed(() => pipelines.value.find((proceso) => proceso.id === detalleId.value) ?? null);

async function verDescartes(proceso: ProcesoEtl) {
  detalleId.value = undefined;
  muestrasDescartes.value = await loadSamples(proceso);
  procesoDescartes.value = proceso;
}

function alElegir(accion: AccionFuente, proceso: ProcesoEtl) {
  const acciones: Record<AccionFuente, () => void> = {
    cargar: () => handleOpenTrigger(proceso),
    descartes: () => void verDescartes(proceso),
    detalle: () => { detalleId.value = proceso.id; },
    historial: () => { servicioHistorial.value = proceso; },
    editar: () => handleOpenEdit(proceso),
    duplicar: () => handleOpenDuplicate(proceso.id),
    alternar: () => handleToggleStatus(proceso),
    eliminar: () => handleOpenDelete(proceso),
  };
  acciones[accion]();
}

/** `?cargar=BTS` llega desde otra pantalla: abre el diálogo de esa fuente una sola vez. */
const route = useRoute();
const router = useRouter();
const detenerPedido = watchEffect(() => {
  const proveedor = route.query.cargar;
  if (typeof proveedor !== "string" || !cargado.value) return;
  const proceso = pipelines.value.find((p) => p.operacion?.proveedor === proveedor);
  if (proceso) handleOpenTrigger(proceso);
  void router.replace({ query: {} });
  void nextTick(() => detenerPedido());
});

/** El alta empieza eligiendo la categoría: catálogo (asistente) u operaciones (servicio mensual). */
const eligiendoCategoria = ref(false);
function elegirCategoria(categoria: "catalogo" | "operaciones") {
  eligiendoCategoria.value = false;
  if (categoria === "catalogo") handleOpenCreate();
  else handleOpenOperation(null);
}
const sinVincular = ref(0);
</script>

<template>
  <div class="space-y-6">
    <EtlServiceManagementHeader
      :stats="cargado ? serviceStats : undefined"
      :proxima="proxima"
      :pausados="catalogosPausados"
      @create="eligiendoCategoria = true"
      @sync-all="handleSyncAll"
      @pause-all="handlePauseAll"
      @resume-all="handleResumeAll"
    />

    <UAlert
      v-if="errorCarga"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="No se pudieron consultar las fuentes"
      :description="errorCarga"
      :actions="[{ label: 'Reintentar', color: 'neutral', variant: 'outline', onClick: () => void reintentarCarga() }]"
    />
    <UAlert
      v-if="sinVincular"
      color="warning"
      variant="subtle"
      icon="i-lucide-unlink"
      :title="`Hay ${sinVincular} aeropuertos sin vincular`"
      :actions="[{ label: 'Revisar', color: 'neutral', variant: 'outline', to: '#correspondencias-titulo' }]"
    />

    <EtlPuestaEnMarcha
      :totales="metricasSistema.estadisticas.value?.totales ?? null"
      :cargando="iniciando ? [iniciando, ...catalogosCargando] : catalogosCargando"
      @iniciar="iniciarPaso"
    />

    <div v-if="!cargado && !errorCarga" class="space-y-2" role="status" aria-label="Cargando fuentes">
      <USkeleton v-for="fila in 4" :key="fila" class="h-14 w-full" />
    </div>
    <EtlPipelineList v-else-if="cargado" :pipelines="pipelines" @accion="alElegir" />

    <!-- Códigos de las fuentes sin vínculo con el catálogo -->
    <section aria-labelledby="correspondencias-titulo" class="space-y-3">
      <div>
        <h2 id="correspondencias-titulo" class="text-lg font-semibold">Datos sin vincular</h2>
        <p class="mt-1 text-sm text-text-muted">Aeropuertos o aerolíneas que una carga no reconoció. Indicá a cuál corresponden. Los códigos de BTS se vinculan en Indicadores.</p>
      </div>
      <SourceIdentities @pendientes="sinVincular = $event" />
    </section>

    <EtlPipelineDetailModal
      :is-open="!!procesoDetalle"
      :proceso="procesoDetalle"
      @close="detalleId = undefined"
      @view-discarded="verDescartes"
    />
    <EtlDiscardedModal
      :is-open="!!procesoDescartes"
      :proceso="procesoDescartes"
      :muestras="muestrasDescartes"
      @close="procesoDescartes = null"
    />
    <EtlCategoriaServicio
      :open="eligiendoCategoria"
      @close="eligiendoCategoria = false"
      @elegir="elegirCategoria"
    />
    <EtlOperationsModal
      v-if="editarOperacion"
      :servicio="pipelineToEdit"
      @close="editarOperacion = false"
    />
    <EtlServiceHistoryModal
      v-if="servicioHistorial"
      :key="servicioHistorial.id"
      :servicio="servicioHistorial"
      @close="servicioHistorial = null"
    />
    <EtlPipelineWizardModal
      :is-open="isWizardModalOpen"
      :pipeline-to-edit="pipelineToEdit"
      @close="isWizardModalOpen = false"
      @save="handleSavePipeline"
    />

    <ConfirmModal
      v-model:open="isDeleteModalOpen"
      title="Eliminar fuente"
      description="Se eliminan su configuración y sus cargas programadas."
      confirm-label="Eliminar definitivamente"
      confirm-icon="i-lucide-trash-2"
      :loading="eliminando"
      @confirm="handleConfirmDelete"
    >
      <p v-if="pipelineToDelete" class="text-sm">
        ¿Eliminar <strong>{{ pipelineToDelete.nombre }}</strong>?
        <span class="mt-1 block truncate font-mono text-xs text-text-dim">
          {{ pipelineToDelete.conexion?.urlEndpoint || "Sin dirección" }}
        </span>
      </p>
    </ConfirmModal>

    <ConfirmModal
      v-model:open="isPauseModalOpen"
      title="Pausar fuente"
      description="Las cargas programadas se suspenden hasta que la reanudes."
      confirm-label="Pausar"
      confirm-color="warning"
      confirm-icon="i-lucide-pause"
      @confirm="handleConfirmPause"
    >
      <p v-if="pipelineToPause" class="text-sm">¿Pausar <strong>{{ pipelineToPause.nombre }}</strong>?</p>
    </ConfirmModal>

    <ConfirmModal
      v-model:open="isDuplicateModalOpen"
      title="Duplicar fuente"
      description="Se crea una copia con la misma configuración, para modificarla sin tocar la original."
      confirm-label="Duplicar"
      confirm-color="primary"
      confirm-icon="i-lucide-copy"
      @confirm="handleConfirmDuplicate"
    >
      <p v-if="pipelineToDuplicate" class="text-sm">¿Duplicar <strong>{{ pipelineToDuplicate.nombre }}</strong>?</p>
    </ConfirmModal>

    <EtlTriggerModal
      :is-open="isTriggerModalOpen"
      :proceso="pipelineForTrigger"
      :busy="ejecutando"
      :conflicto-activo="conflictoActivo"
      @close="isTriggerModalOpen = false"
      @confirm="handleConfirmTrigger"
    />
  </div>
</template>
