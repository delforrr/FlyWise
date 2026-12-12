<script setup lang="ts">
import { computed } from "vue";
import { formatearFechaHora } from "~/shared/utils/formato";
import type { EventoEjecucion } from "../services/etlService";
import type { EjecucionHistorial } from "../types/etl";
import { resumenFilas } from "../utils/resumenFilas";

/** Eventos más recientes del registro a la vista; el resto queda en el historial. */
const EVENTOS_VISIBLES = 6;

const props = defineProps<{ trabajo: EjecucionHistorial; eventos?: EventoEjecucion[] }>();
const emit = defineEmits<{ historial: [] }>();
const enCola = computed(() => props.trabajo.estado === "pending");
const recientes = computed(() => (props.eventos ?? []).slice(-EVENTOS_VISIBLES));
</script>

<template>
  <section class="space-y-3 rounded-lg border border-info/40 bg-info/5 p-4" aria-labelledby="carga-en-curso">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h2 id="carga-en-curso" class="flex items-center gap-2 font-semibold">
        <UIcon :name="enCola ? 'i-lucide-hourglass' : 'i-lucide-loader-circle'" class="size-4 text-info" :class="{ 'animate-spin': !enCola }" />
        {{ enCola ? "Carga en cola" : "Carga en curso" }}
      </h2>
      <div class="flex items-center gap-3">
        <span class="text-sm text-text-muted">{{ trabajo.iniciadoEn ? `Empezó ${formatearFechaHora(trabajo.iniciadoEn)}` : "Espera su turno" }}</span>
        <UButton size="sm" color="neutral" variant="outline" icon="i-lucide-history" @click="emit('historial')">Ver historial</UButton>
      </div>
    </div>
    <UProgress :model-value="enCola ? 0 : trabajo.progresoPercent ?? null" size="sm" aria-label="Avance de la carga" />
    <p class="text-sm tabular-nums" role="status">{{ resumenFilas(trabajo.filasProcesadas, trabajo.filasDescartadas, trabajo.filasExcluidas) }}</p>
    <ol v-if="recientes.length" class="space-y-0.5 border-l border-border-subtle pl-3 text-xs text-text-muted" aria-label="Últimos pasos de la carga" aria-live="polite">
      <li v-for="evento in recientes" :key="evento.id" :class="{ 'text-error': evento.nivel === 'error', 'text-warning': evento.nivel === 'warn' }">
        <span class="tabular-nums">{{ formatearFechaHora(evento.creadoEn) }}</span> {{ evento.mensaje }}
      </li>
    </ol>
  </section>
</template>
