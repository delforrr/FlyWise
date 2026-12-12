<script setup lang="ts">
import type { CargaFuente } from "../../types/fuente";
import { formatearCantidad, formatearFechaHora, formatearPorcentaje } from "../../utils/formato";
import { presentarCarga } from "../../utils/presentacionCarga";

/** Una carga del historial: estado, filas, tasa de éxito y, si corresponde, reintentar. */
defineProps<{ carga: CargaFuente; titulo: string; guardando?: boolean }>();
const emit = defineEmits<{ reintentar: [id: string] }>();
defineSlots<{ acciones?: () => unknown }>();
</script>

<template>
  <li class="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-3 py-2.5 sm:grid-cols-[7rem_1fr_auto]">
    <div class="col-span-2 flex flex-wrap items-center gap-1.5 sm:col-span-1 sm:flex-col sm:items-start">
      <UBadge :color="presentarCarga(carga).color" variant="subtle" :label="presentarCarga(carga).etiqueta" />
      <UBadge v-if="carga.vigente" color="neutral" variant="outline" size="sm" label="Vigente" />
    </div>
    <div class="min-w-0">
      <p class="text-sm font-medium text-text-main">{{ titulo }}</p>
      <p class="text-xs tabular-nums text-text-muted">
        {{ formatearCantidad(carga.filasProcesadas) }} procesadas · {{ formatearCantidad(carga.filasDescartadas) }} descartadas
        <template v-if="carga.tasaExitoPercent != null"> · {{ formatearPorcentaje(carga.tasaExitoPercent) }} de éxito</template>
        · Intento {{ carga.intento }}
        <template v-if="carga.finalizadoEn ?? carga.iniciadoEn"> · {{ formatearFechaHora(carga.finalizadoEn ?? carga.iniciadoEn) }}</template>
      </p>
      <p v-if="carga.estado === 'failed' && carga.mensajeError" class="mt-0.5 text-xs wrap-anywhere text-error">{{ carga.mensajeError }}</p>
    </div>
    <div class="flex items-center justify-end gap-1.5">
      <slot name="acciones" />
      <UButton
        v-if="carga.reintentable" color="neutral" size="sm" icon="i-lucide-rotate-cw" :disabled="guardando"
        :variant="carga.estado === 'failed' ? 'outline' : 'ghost'"
        aria-label="Reintentar" title="Reintentar" @click="emit('reintentar', carga.id)"
      >
        <template v-if="carga.estado === 'failed'">Reintentar</template>
      </UButton>
    </div>
  </li>
</template>
