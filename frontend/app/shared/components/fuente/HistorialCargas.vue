<script setup lang="ts">
import { computed } from "vue";
import type { CargaFuente } from "../../types/fuente";
import { nombreMes } from "../../utils/mesObservado";
import FilaCarga from "./FilaCarga.vue";

/** Cargas recientes de una fuente, con sus descartes; el slot `acciones` agrega las propias. */
const props = defineProps<{
  cargas: CargaFuente[];
  cargando?: boolean;
  guardando?: boolean;
  /** Separa las cargas bajo el mes que cargaron, en grupos plegables; solo el más reciente abierto. */
  porMes?: boolean;
}>();
const emit = defineEmits<{ reintentar: [id: string] }>();
defineSlots<{ acciones?: (props: { carga: CargaFuente }) => unknown }>();

const titulo = ({ periodo, alcance }: CargaFuente) =>
  [!props.porMes && periodo && nombreMes(periodo), alcance].filter(Boolean).join(" · ") || "Carga";

const grupos = computed(() => {
  const porRotulo = new Map<string, CargaFuente[]>();
  for (const carga of props.cargas) {
    const rotulo = carga.periodo ? nombreMes(carga.periodo) : "Sin mes";
    porRotulo.set(rotulo, [...(porRotulo.get(rotulo) ?? []), carga]);
  }
  return [...porRotulo].map(([rotulo, cargas]) => ({
    rotulo,
    cargas,
    fallidas: cargas.filter((carga) => carga.estado === "failed").length,
  }));
});
const LISTA = "divide-y divide-border-subtle overflow-hidden rounded-lg border border-border-subtle";
</script>

<template>
  <UProgress v-if="cargando && !cargas.length" :model-value="null" size="xs" aria-label="Cargando historial" />
  <UEmpty v-else-if="!cargas.length" variant="naked" icon="i-lucide-history" title="Todavía no hay cargas." />
  <section v-else class="space-y-2 border-t border-border-subtle pt-4">
    <h3 class="text-sm font-semibold text-text-main">Historial de cargas</h3>
    <template v-if="porMes">
      <UCollapsible v-for="(grupo, indice) in grupos" :key="grupo.rotulo" :default-open="indice === 0" class="group">
        <UButton
          color="neutral" variant="ghost" block trailing-icon="i-lucide-chevron-down"
          :ui="{ base: 'justify-between px-2', trailingIcon: 'group-data-[state=open]:rotate-180 motion-safe:transition-transform text-text-muted' }"
        >
          <span class="text-xs font-semibold text-text-main">{{ grupo.rotulo }}</span>
          <span class="ms-auto text-xs font-normal tabular-nums text-text-muted">
            {{ grupo.cargas.length }} {{ grupo.cargas.length === 1 ? "carga" : "cargas" }}<template v-if="grupo.fallidas"> · {{ grupo.fallidas }} con error</template>
          </span>
        </UButton>
        <template #content>
          <ul :class="[LISTA, 'mt-1']" :aria-label="`Cargas de ${grupo.rotulo}`">
            <FilaCarga v-for="carga in grupo.cargas" :key="carga.id" :carga="carga" :titulo="titulo(carga)" :guardando="guardando" @reintentar="emit('reintentar', $event)">
              <template #acciones><slot name="acciones" :carga="carga" /></template>
            </FilaCarga>
          </ul>
        </template>
      </UCollapsible>
    </template>
    <ul v-else :class="LISTA" aria-label="Historial de cargas">
      <FilaCarga v-for="carga in cargas" :key="carga.id" :carga="carga" :titulo="titulo(carga)" :guardando="guardando" @reintentar="emit('reintentar', $event)">
        <template #acciones><slot name="acciones" :carga="carga" /></template>
      </FilaCarga>
    </ul>
  </section>
</template>
