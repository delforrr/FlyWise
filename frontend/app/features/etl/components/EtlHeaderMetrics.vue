<script setup lang="ts">
import type { EtlGlobalMetrics } from "../types/etl";

defineProps<{ metricas: EtlGlobalMetrics }>();
</script>

<template>
  <div class="space-y-5">
    <header class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-2xl font-semibold">Monitoreo de ingestas</h1>
      <UButton to="/admin/servicios" icon="i-lucide-settings" color="neutral" variant="outline">
        Gestionar en Servicios
      </UButton>
    </header>
    <UCard variant="subtle" :ui="{ body: 'p-0 sm:p-0' }">
      <dl class="grid grid-cols-2 lg:grid-cols-5">
        <div class="p-4 border-b border-r border-border-subtle lg:border-b-0">
          <dt class="text-sm text-text-muted">Estado de ingestas</dt>
          <dd class="mt-1 font-semibold">{{ metricas.systemHealth === "optimal" ? "Al día" : metricas.systemHealth === "syncing" ? "En ejecución" : "Requiere atención" }}</dd>
        </div>
        <div class="p-4 border-b border-border-subtle lg:border-b-0 lg:border-r">
          <dt class="text-sm text-text-muted">Ejecuciones activas</dt>
          <dd class="mt-1 text-xl font-semibold tabular-nums">{{ metricas.activeJobsCount }}</dd>
        </div>
        <div class="p-4 border-r border-border-subtle">
          <dt class="text-sm text-text-muted">Filas procesadas</dt>
          <dd class="mt-1 text-xl font-semibold tabular-nums">{{ metricas.totalAeroRecords.toLocaleString("es-AR") }}</dd>
        </div>
        <div class="p-4 border-r border-border-subtle">
          <dt class="text-sm text-text-muted">Filas descartadas</dt>
          <dd class="mt-1 text-xl font-semibold tabular-nums">{{ metricas.totalDiscardedCount.toLocaleString("es-AR") }}</dd>
        </div>
        <div class="p-4">
          <dt class="text-sm text-text-muted">Tasa de éxito</dt>
          <dd class="mt-1 text-xl font-semibold tabular-nums">{{ metricas.successRatePercent.toLocaleString("es-AR", { maximumFractionDigits: 1 }) }}%</dd>
        </div>
      </dl>
    </UCard>
  </div>
</template>
