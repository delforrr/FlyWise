<script setup lang="ts">
import { ENLACE_MONITOREO } from "../../composables/useCargasFuente";
import type { CargaFuente } from "../../types/fuente";
import { formatearCantidad } from "../../utils/formato";
import { presentarCarga } from "../../utils/presentacionCarga";

/** Cargas recientes de una fuente, con sus descartes; el slot `acciones` agrega las propias. */
defineProps<{ cargas: CargaFuente[]; cargando?: boolean; guardando?: boolean }>();
const emit = defineEmits<{ reintentar: [id: string] }>();
defineSlots<{ acciones?: (props: { carga: CargaFuente }) => unknown }>();
</script>

<template>
  <UProgress v-if="cargando && !cargas.length" :model-value="null" size="xs" aria-label="Cargando historial" />
  <UEmpty v-else-if="!cargas.length" variant="naked" icon="i-lucide-history" title="Todavía no hay cargas." />
  <ul v-else class="divide-y divide-border-subtle" aria-label="Historial de cargas">
    <li v-for="carga in cargas" :key="carga.id" class="flex flex-wrap items-center gap-3 py-3 text-sm">
      <UBadge :color="presentarCarga(carga).color" variant="subtle" :label="presentarCarga(carga).etiqueta" />
      <UBadge v-if="carga.vigente" color="neutral" variant="outline" label="Vigente" />
      <div class="min-w-48 flex-1">
        <p>
          {{ [carga.periodo, carga.alcance].filter(Boolean).join(" · ") || "Carga" }} · Intento {{ carga.intento }} ·
          {{ formatearCantidad(carga.filasProcesadas) }} procesadas / {{ formatearCantidad(carga.filasDescartadas) }} descartadas
        </p>
        <p v-if="carga.estado === 'failed' && carga.mensajeError" class="wrap-anywhere text-error">{{ carga.mensajeError }}</p>
      </div>
      <slot name="acciones" :carga="carga" />
      <UButton v-if="carga.reintentable" color="neutral" variant="outline" size="sm" :disabled="guardando" @click="emit('reintentar', carga.id)">Reintentar</UButton>
      <UButton color="neutral" variant="ghost" size="sm" :to="ENLACE_MONITOREO">Monitoreo</UButton>
    </li>
  </ul>
</template>
