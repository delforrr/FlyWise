<script setup lang="ts">
import type { ProcesoEtl } from "~/features/etl/types/etl";
import type { MuestraDescartada } from "~/shared/types/ejecucion";
import { useEtlMonitoring } from "~/features/etl/composables/useEtlMonitoring";
import { useMetricasSistema } from "~/features/etl/composables/useMetricasSistema";
import EtlPipelineList from "~/features/etl/components/EtlPipelineList.vue";
import EtlPipelineDetailModal from "~/features/etl/components/EtlPipelineDetailModal.vue";

/** Monitoreo es de solo lectura: estado, incidencias y actividad. Las acciones viven en Servicios. */
definePageMeta({
  layout: "admin",
});

useSeoMeta({
  title: "FlyWise — Monitoreo de ingestas",
  description: "Estado de las fuentes de datos, incidencias y actividad reciente de las cargas.",
});

const { pipelines, error, logs, globalMetrics, clearLogs, loadSamples, isRefreshing, colas, enVivo, errorEnVivo } = useEtlMonitoring();
const metricas = useMetricasSistema();
onMounted(() => { void metricas.cargar(); });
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

const fallidas = computed(() => pipelines.value.filter((pipeline) => pipeline.estado === "error"));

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
    <UAlert v-if="error" color="error" variant="subtle" title="No se pudo actualizar el monitoreo" :description="error" />
    <EtlHeaderMetrics :metricas="globalMetrics" />

    <EtlColasMonitoreo :colas="colas" :en-vivo="enVivo" :error="errorEnVivo" />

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
      :actions="[{ label: 'Reintentar en Servicios', color: 'neutral', variant: 'outline', to: '/admin/servicios' }]"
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

    <div class="space-y-3">
      <div class="flex justify-end">
        <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-refresh-cw" :loading="metricas.cargando.value" @click="metricas.cargar()">
          Actualizar métricas
        </UButton>
      </div>
      <EtlMetricasSistema :estadisticas="metricas.estadisticas.value" :cargando="metricas.cargando.value" :error="metricas.error.value" />
    </div>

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
