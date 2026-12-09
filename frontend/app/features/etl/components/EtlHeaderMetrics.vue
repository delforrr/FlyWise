<script setup lang="ts">
import { formatearCantidad } from "~/shared/utils/formato";
import { computed } from "vue";
import type { EtlGlobalMetrics } from "../types/etl";

const props = defineProps<{ metricas: EtlGlobalMetrics; conProblemas?: number }>();

const ESTADO_GENERAL: Record<EtlGlobalMetrics["systemHealth"], string> = {
  loading: "Consultando…",
  optimal: "Al día",
  syncing: "En ejecución",
  attention_needed: "Requiere atención",
};
const cargando = computed(() => props.metricas.systemHealth === "loading");
</script>

<template>
  <div class="space-y-5">
    <header class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-2xl font-semibold">Resumen de cargas</h1>
      <UButton to="/admin/servicios" icon="i-lucide-settings" color="neutral" variant="outline">
        Gestionar fuentes
      </UButton>
    </header>
    <UCard variant="subtle" :ui="{ body: 'p-0 sm:p-0' }">
      <dl class="grid grid-cols-2 lg:grid-cols-4">
        <div class="p-4 border-b border-r border-border-subtle lg:border-b-0">
          <dt class="text-sm text-text-muted">Estado general</dt>
          <dd class="mt-1 font-semibold" :class="{ 'text-warning': metricas.systemHealth === 'attention_needed' }">{{ ESTADO_GENERAL[metricas.systemHealth] }}</dd>
        </div>
        <div class="p-4 border-b border-border-subtle lg:border-b-0 lg:border-r">
          <dt class="text-sm text-text-muted">Cargas en curso</dt>
          <dd class="mt-1 text-xl font-semibold tabular-nums"><USkeleton v-if="cargando" class="h-7 w-10" /><template v-else>{{ metricas.activeJobsCount }}</template></dd>
        </div>
        <div class="p-4 border-r border-border-subtle">
          <dt class="text-sm text-text-muted">Filas cargadas</dt>
          <dd class="mt-1 text-xl font-semibold tabular-nums"><USkeleton v-if="cargando" class="h-7 w-24" /><template v-else>{{ formatearCantidad(metricas.totalAeroRecords) }}</template></dd>
        </div>
        <div class="p-4">
          <dt class="text-sm text-text-muted">Fuentes con problemas</dt>
          <dd class="mt-1 text-xl font-semibold tabular-nums" :class="conProblemas ? 'text-warning' : ''"><USkeleton v-if="cargando" class="h-7 w-10" /><template v-else>{{ conProblemas ?? 0 }}</template></dd>
        </div>
      </dl>
    </UCard>
  </div>
</template>
