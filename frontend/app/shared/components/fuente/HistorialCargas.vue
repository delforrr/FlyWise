<script setup lang="ts">
import { computed } from "vue";
import { ENLACE_MONITOREO } from "../../composables/useCargasFuente";
import type { CargaFuente } from "../../types/fuente";
import { formatearCantidad, formatearFechaHora } from "../../utils/formato";
import { nombreMes } from "../../utils/mesObservado";
import { presentarCarga } from "../../utils/presentacionCarga";

/** Cargas recientes de una fuente, con sus descartes; el slot `acciones` agrega las propias. */
const props = defineProps<{
  cargas: CargaFuente[];
  cargando?: boolean;
  guardando?: boolean;
  /** Separa las cargas bajo el mes que cargaron. */
  porMes?: boolean;
}>();
const emit = defineEmits<{ reintentar: [id: string] }>();
defineSlots<{ acciones?: (props: { carga: CargaFuente }) => unknown }>();

const titulo = ({ periodo, alcance }: CargaFuente) =>
  [!props.porMes && periodo && nombreMes(periodo), alcance].filter(Boolean).join(" · ") || "Carga";

const grupos = computed(() => {
  if (!props.porMes) return [{ rotulo: "", cargas: props.cargas }];
  const porRotulo = new Map<string, CargaFuente[]>();
  for (const carga of props.cargas) {
    const rotulo = carga.periodo ? nombreMes(carga.periodo) : "Sin mes";
    porRotulo.set(rotulo, [...(porRotulo.get(rotulo) ?? []), carga]);
  }
  return [...porRotulo].map(([rotulo, cargas]) => ({ rotulo, cargas }));
});
</script>

<template>
  <UProgress v-if="cargando && !cargas.length" :model-value="null" size="xs" aria-label="Cargando historial" />
  <UEmpty v-else-if="!cargas.length" variant="naked" icon="i-lucide-history" title="Todavía no hay cargas." />
  <section v-else class="space-y-2 border-t border-border-subtle pt-4">
    <h3 class="text-sm font-semibold text-text-main">Historial de cargas</h3>
    <div v-for="grupo in grupos" :key="grupo.rotulo" class="space-y-1">
      <h4 v-if="grupo.rotulo" class="text-xs font-semibold text-text-muted">{{ grupo.rotulo }}</h4>
      <ul class="divide-y divide-border-subtle overflow-hidden rounded-lg border border-border-subtle" :aria-label="grupo.rotulo ? `Cargas de ${grupo.rotulo}` : 'Historial de cargas'">
      <li v-for="carga in grupo.cargas" :key="carga.id" class="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-3 py-2.5 sm:grid-cols-[7rem_1fr_auto]">
        <div class="col-span-2 flex flex-wrap items-center gap-1.5 sm:col-span-1 sm:flex-col sm:items-start">
          <UBadge :color="presentarCarga(carga).color" variant="subtle" :label="presentarCarga(carga).etiqueta" />
          <UBadge v-if="carga.vigente" color="neutral" variant="outline" size="sm" label="Vigente" />
        </div>
        <div class="min-w-0">
          <p class="text-sm font-medium text-text-main">{{ titulo(carga) }}</p>
          <p class="text-xs tabular-nums text-text-muted">
            {{ formatearCantidad(carga.filasProcesadas) }} procesadas · {{ formatearCantidad(carga.filasDescartadas) }} descartadas · Intento {{ carga.intento }}
            <template v-if="carga.finalizadoEn ?? carga.iniciadoEn"> · {{ formatearFechaHora(carga.finalizadoEn ?? carga.iniciadoEn) }}</template>
          </p>
          <p v-if="carga.estado === 'failed' && carga.mensajeError" class="mt-0.5 text-xs wrap-anywhere text-error">{{ carga.mensajeError }}</p>
        </div>
        <div class="flex items-center justify-end gap-1.5">
          <slot name="acciones" :carga="carga" />
          <UButton
            v-if="carga.reintentable" color="neutral" size="sm" icon="i-lucide-rotate-cw" :disabled="guardando"
            :variant="carga.estado === 'failed' ? 'outline' : 'ghost'"
            aria-label="Reintentar" title="Reintentar" @click="emit('reintentar', carga.id)"
          >
            <template v-if="carga.estado === 'failed'">Reintentar</template>
          </UButton>
          <UButton color="neutral" variant="ghost" size="sm" icon="i-lucide-activity" :to="ENLACE_MONITOREO" aria-label="Ver en Monitoreo" title="Ver en Monitoreo" />
        </div>
      </li>
      </ul>
    </div>
  </section>
</template>
