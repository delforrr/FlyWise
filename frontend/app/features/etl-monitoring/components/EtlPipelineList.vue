<script setup lang="ts">
import { ref, computed } from "vue";
import type { ProcesoEtl } from "../types/etl";
import EtlPipelineCard from "./EtlPipelineCard.vue";
import EtlPipelineTable from "./EtlPipelineTable.vue";
import EtlPipelineNavigator from "./EtlPipelineNavigator.vue";

interface Props {
  pipelines: ProcesoEtl[];
  cargando?: boolean;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  (e: "trigger-sync", proceso: ProcesoEtl): void;
  (e: "pause", id: ProcesoEtl["id"]): void;
  (e: "resume", id: ProcesoEtl["id"]): void;
  (e: "retry", id: ProcesoEtl["id"]): void;
  (e: "view-discarded", proceso: ProcesoEtl): void;
  (e: "view-detail", proceso: ProcesoEtl): void;
}>();

// Vista por defecto: "table", opcionalmente "cards"
const viewMode = useState<"table" | "cards">("etl_view_mode", () => "table");
const currentFilter = ref<"all" | "running" | "success" | "has_issues">(
  "all",
);
const searchQuery = ref("");

const filteredPipelines = computed(() => {
  return props.pipelines.filter((p) => {
    if (currentFilter.value === "running" && p.estado !== "running")
      return false;
    if (currentFilter.value === "success" && p.estado !== "success")
      return false;
    if (
      currentFilter.value === "has_issues" &&
      p.filasDescartadas === 0 &&
      p.estado !== "error"
    )
      return false;

    if (searchQuery.value.trim() !== "") {
      const q = searchQuery.value.toLowerCase();
      const matchName = p.nombre.toLowerCase().includes(q);
      const matchDataset = p.nombreConjunto.toLowerCase().includes(q);
      const matchDesc = p.descripcion.toLowerCase().includes(q);
      if (!matchName && !matchDataset && !matchDesc) return false;
    }

    return true;
  });
});

const counts = computed(() => ({
  all: props.pipelines.length,
  running: props.pipelines.filter((p) => p.estado === "running").length,
  success: props.pipelines.filter((p) => p.estado === "success").length,
  has_issues: props.pipelines.filter(
    (p) => p.filasDescartadas > 0 || p.estado === "error",
  ).length,
}));

const filterTabs = computed(() => [
  { label: "Todos", value: "all", count: counts.value.all },
  { label: "En ejecución", value: "running", count: counts.value.running },
  { label: "Al día", value: "success", count: counts.value.success },
  {
    label: "Incidencias",
    value: "has_issues",
    count: counts.value.has_issues,
  },
]);
</script>

<template>
  <div class="space-y-4">
    <!-- Barra de Herramientas: Pestañas de filtro, Búsqueda y Selector de Vista -->
    <div
      class="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
    >
      <!-- Pestañas de estado -->
      <EtlPipelineNavigator v-model="currentFilter" :items="filterTabs" />

      <!-- Búsqueda rápida y Selector de Vista -->
      <div class="flex items-center gap-2 w-full sm:w-auto">
        <div class="w-full sm:w-60">
          <UInput
            v-model="searchQuery"
            icon="i-lucide-search"
            placeholder="Buscar fuente..."
            size="md"
            class="w-full rounded-lg text-xs"
          />
        </div>

        <!-- Conmutador de Vista con UFieldGroup -->
        <UFieldGroup class="hidden shrink-0 md:flex">
          <UTooltip text="Vista en Lista / Tabla">
            <UButton
              size="xs"
              :variant="viewMode === 'table' ? 'solid' : 'outline'"
              :color="viewMode === 'table' ? 'primary' : 'neutral'"
              icon="i-lucide-list"
              aria-label="Vista de lista / tabla"
              class="cursor-pointer"
              @click="viewMode = 'table'"
            />
          </UTooltip>

          <UTooltip text="Vista en Tarjetas">
            <UButton
              size="xs"
              :variant="viewMode === 'cards' ? 'solid' : 'outline'"
              :color="viewMode === 'cards' ? 'primary' : 'neutral'"
              icon="i-lucide-layout-grid"
              aria-label="Vista de tarjetas"
              class="cursor-pointer"
              @click="viewMode = 'cards'"
            />
          </UTooltip>
        </UFieldGroup>
      </div>
    </div>

    <!-- Contenido según Modo de Vista -->
    <div v-if="filteredPipelines.length > 0">
      <!-- Vista 1: Lista -->
      <EtlPipelineTable
        v-if="viewMode === 'table'"
        :pipelines="filteredPipelines"
        @trigger-sync="emit('trigger-sync', $event)"
        @pause="emit('pause', $event)"
        @resume="emit('resume', $event)"
        @retry="emit('retry', $event)"
        @view-discarded="emit('view-discarded', $event)"
        @view-detail="emit('view-detail', $event)"
      />

      <!-- Vista 2: Tarjetas -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4" :class="{ 'md:hidden': viewMode === 'table' }">
        <EtlPipelineCard
          v-for="p in filteredPipelines"
          :key="p.id"
          :proceso="p"
          @trigger-sync="emit('trigger-sync', $event)"
          @pause="emit('pause', $event)"
          @resume="emit('resume', $event)"
          @retry="emit('retry', $event)"
          @view-discarded="emit('view-discarded', $event)"
          @view-detail="emit('view-detail', $event)"
        />
      </div>
    </div>

    <!-- Estado vacío cuando el filtro no arroja resultados -->
    <p v-else-if="cargando" role="status" class="p-4 text-sm text-text-muted">Cargando fuentes…</p>
    <UEmpty
      v-else
      icon="i-lucide-inbox"
      :title="pipelines.length ? 'No hay fuentes que coincidan con los filtros' : 'No hay fuentes configuradas'"
      variant="naked"
      class="p-8 text-center rounded-xl border border-border-subtle bg-surface-card"
    />
  </div>
</template>
