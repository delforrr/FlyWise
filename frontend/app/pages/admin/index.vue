<script setup lang="ts">
import type { TargetEntity } from "~/features/etl/types/etl";
import { useServiciosPagina } from "~/features/etl/composables/useServiciosPagina";
import { useMetricasSistema } from "~/features/etl/composables/useMetricasSistema";
import { formatearFechaHora } from "~/shared/utils/formato";
import EtlServiceManagementHeader from "~/features/etl/components/EtlServiceManagementHeader.vue";
import EtlPuestaEnMarcha from "~/features/etl/components/EtlPuestaEnMarcha.vue";
import EtlPipelineList from "~/features/etl/components/EtlPipelineList.vue";
import ModalesFuente from "~/features/etl/components/ModalesFuente.vue";
import { PUBLICADAS } from "~/features/etl/utils/fuentesPublicadas";
import SourceIdentities from "~/features/catalog/components/SourceIdentities.vue";

definePageMeta({
  layout: "admin",
});

useSeoMeta({
  title: "FlyWise — Cargas",
  description: "De dónde salen los datos de FlyWise, cómo fue cada carga y qué necesita atención.",
});

/** `pagina` agrupa el estado que también usan los diálogos. */
const pagina = reactive(useServiciosPagina());
const {
  handleResumeAll, handleSyncAll, handlePauseAll, handleOpenTrigger, alElegir, iniciarCatalogo, reintentarCarga,
} = pagina;
const pipelines = computed(() => pagina.pipelines);

const proxima = computed(() => {
  const programadas = pipelines.value.filter((p) => !p.pausado && !Number.isNaN(Date.parse(p.nextScheduledSync)));
  const primera = programadas.sort((a, b) => Date.parse(a.nextScheduledSync) - Date.parse(b.nextScheduledSync))[0];
  return primera && `${primera.nombre}, ${formatearFechaHora(primera.nextScheduledSync)}`;
});

const metricasSistema = useMetricasSistema();
onMounted(() => void metricasSistema.cargar());
// Una carga que termina puede haber completado un paso de la puesta en marcha.
watch(() => pagina.globalMetrics.lastGlobalSync, () => void metricasSistema.cargar());

const catalogosCargando = computed(() => pipelines.value.flatMap((p) => (p.estado === "running" && p.entidadDestino ? [p.entidadDestino] : [])));
const iniciando = ref<TargetEntity>();
async function iniciarPaso(entidad: TargetEntity) {
  iniciando.value = entidad;
  // El fallo ya lo informa useBackendRequest.
  await iniciarCatalogo(entidad).catch(() => undefined);
  iniciando.value = undefined;
}

/** `?cargar=BTS` llega desde otra pantalla: abre el diálogo de esa fuente una sola vez. */
const route = useRoute();
const router = useRouter();
const detenerPedido = watchEffect(() => {
  const proveedor = route.query.cargar;
  if (typeof proveedor !== "string" || !pagina.cargado) return;
  const proceso = pipelines.value.find((p) => p.operacion?.proveedor === proveedor);
  if (proceso) handleOpenTrigger(proceso);
  void router.replace({ query: {} });
  void nextTick(() => detenerPedido());
});

const eligiendoCategoria = ref(false);
const sinVincular = ref(0);
</script>

<template>
  <div class="space-y-6">
    <EtlServiceManagementHeader
      :stats="pagina.cargado ? pagina.serviceStats : undefined"
      :proxima="proxima"
      :pausados="pagina.catalogosPausados"
      @create="eligiendoCategoria = true"
      @sync-all="handleSyncAll"
      @pause-all="handlePauseAll"
      @resume-all="handleResumeAll"
    />

    <UAlert
      v-if="pagina.errorCarga"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="No se pudieron consultar las fuentes"
      :description="pagina.errorCarga"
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

    <div v-if="!pagina.cargado && !pagina.errorCarga" class="space-y-2" role="status" aria-label="Cargando fuentes">
      <USkeleton v-for="fila in 4" :key="fila" class="h-14 w-full" />
    </div>
    <EtlPipelineList v-else-if="pagina.cargado" :pipelines="pipelines" :filtro-inicial="route.query.estado === 'problemas' ? 'has_issues' : undefined" @accion="alElegir" />

    <section aria-labelledby="publicadas-titulo" class="space-y-2">
      <h2 id="publicadas-titulo" class="text-lg font-semibold">Actividad y puntualidad de aeropuertos</h2>
      <ul class="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-surface-card">
        <li v-for="fuente in PUBLICADAS" :key="fuente.id">
          <NuxtLink :to="`/admin/fuentes/${fuente.id}`" class="flex items-center justify-between gap-3 px-4 py-3 hover:bg-surface-accent">
            <span><span class="block text-sm font-medium">{{ fuente.nombre }}</span><span class="block text-xs text-text-muted">{{ fuente.descripcion }}</span></span>
            <UIcon name="i-lucide-chevron-right" class="size-4 shrink-0 text-text-muted" />
          </NuxtLink>
        </li>
      </ul>
    </section>

    <!-- Códigos de las fuentes sin vínculo con el catálogo -->
    <section aria-labelledby="correspondencias-titulo" class="space-y-3">
      <div>
        <h2 id="correspondencias-titulo" class="text-lg font-semibold">Datos sin vincular</h2>
        <p class="mt-1 text-sm text-text-muted">Aeropuertos o aerolíneas que una carga no reconoció. Indicá a cuál corresponden. Los códigos de BTS se vinculan en la ficha de BTS.</p>
      </div>
      <SourceIdentities @pendientes="sinVincular = $event" />
    </section>

    <ModalesFuente v-model:eligiendo="eligiendoCategoria" :pagina="pagina" />
  </div>
</template>
