<script setup lang="ts">
import type { ProcesoEtl, TargetEntity } from "~/features/etl/types/etl";
import type { MuestraDescartada } from "~/shared/types/ejecucion";
import { useEtlMonitoring } from "~/features/etl/composables/useEtlMonitoring";
import { tieneProblema } from "~/features/etl/utils/estadoEtl";
import EtlPuestaEnMarcha from "~/features/etl/components/EtlPuestaEnMarcha.vue";
import { useMetricasSistema } from "~/features/etl/composables/useMetricasSistema";
import EtlPipelineList from "~/features/etl/components/EtlPipelineList.vue";
import EtlPipelineDetailModal from "~/features/etl/components/EtlPipelineDetailModal.vue";

/** Estado, incidencias y actividad. La única acción es la primera carga guiada; el resto vive en Fuentes de datos. */
definePageMeta({
  layout: "admin",
});

useSeoMeta({
  title: "FlyWise — Resumen de cargas",
  description: "Cómo están los datos de FlyWise y qué pasó en las últimas cargas.",
});

const { pipelines, error, logs, globalMetrics, clearLogs, loadSamples, isRefreshing, iniciarCatalogo } = useEtlMonitoring();
const route = useRoute();
const metricasSistema = useMetricasSistema();
onMounted(() => void metricasSistema.cargar());
// Una carga que termina puede haber completado un paso de la puesta en marcha.
watch(() => globalMetrics.value.lastGlobalSync, () => void metricasSistema.cargar());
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

const fallidas = computed(() => pipelines.value.filter((pipeline) => pipeline.estado === "error"));

const conProblemas = computed(() => pipelines.value.filter(tieneProblema).length);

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
</script>

<template>
  <div class="space-y-8">
    <UAlert v-if="error" color="error" variant="subtle" title="No se pudo actualizar el resumen" :description="error" />
    <EtlHeaderMetrics :metricas="globalMetrics" :con-problemas="conProblemas" />
    <EtlPuestaEnMarcha
      :totales="metricasSistema.estadisticas.value?.totales ?? null"
      :cargando="iniciando ? [iniciando, ...catalogosCargando] : catalogosCargando"
      @iniciar="iniciarPaso"
    />

    <UAlert
      v-for="pipeline in fallidas"
      :key="pipeline.id"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="pipeline.nombre + ' · La carga falló'"
      :description="pipeline.currentStepMessage"
      :actions="[{ label: 'Ir a Fuentes de datos', color: 'neutral', variant: 'outline', to: '/admin/servicios' }]"
    />

    <section class="space-y-4" aria-labelledby="fuentes-titulo">
      <h2 id="fuentes-titulo" class="text-lg font-semibold">Fuentes</h2>
      <EtlPipelineList
        v-if="!error || pipelines.length"
        :pipelines="pipelines"
        :cargando="isRefreshing && !pipelines.length"
        @view-discarded="verDescartes"
        @view-detail="detalleId = $event.id"
      />
    </section>

    <section id="actividad-reciente" ref="actividad" tabindex="-1" aria-label="Actividad reciente" class="scroll-mt-32">
      <EtlLiveLogFeed :logs="logs" @clear-logs="clearLogs" />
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
  </div>
</template>
