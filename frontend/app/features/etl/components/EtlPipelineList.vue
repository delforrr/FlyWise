<script setup lang="ts">
import { ref, computed } from "vue";
import type { ProcesoEtl } from "../types/etl";
import type { AccionFuente } from "../utils/accionFuente";
import { tieneProblema } from "../utils/estadoEtl";
import EtlPipelineCard from "./EtlPipelineCard.vue";
import EtlPipelineTable from "./EtlPipelineTable.vue";
import EtlPipelineNavigator from "./EtlPipelineNavigator.vue";

interface Props {
  pipelines: ProcesoEtl[];
  cargando?: boolean;
  /** Pestaña abierta al llegar desde un enlace. */
  filtroInicial?: "has_issues";
}

const props = defineProps<Props>();

const emit = defineEmits<{ accion: [tipo: AccionFuente, proceso: ProcesoEtl] }>();

// Vista por defecto: "table", opcionalmente "cards"
const viewMode = useState<"table" | "cards">("etl_view_mode", () => "table");
/** Una carga que espera la cuota sigue abierta: cuenta como en ejecución. */
const enEjecucion = (p: ProcesoEtl) => p.estado === "running" || p.estado === "espera";
const currentFilter = ref<"all" | "running" | "success" | "has_issues">(props.filtroInicial ?? "all");
const searchQuery = ref("");

const filteredPipelines = computed(() => {
  return props.pipelines.filter((p) => {
    if (currentFilter.value === "running" && !enEjecucion(p))
      return false;
    if (currentFilter.value === "success" && p.estado !== "success")
      return false;
    if (currentFilter.value === "has_issues" && !tieneProblema(p)) return false;

    if (searchQuery.value.trim() !== "") {
      const q = searchQuery.value.toLowerCase();
      const matchName = p.nombre.toLowerCase().includes(q);
      const matchDataset = (p.proveedor ?? '').toLowerCase().includes(q);
      const matchDesc = p.descripcion.toLowerCase().includes(q);
      if (!matchName && !matchDataset && !matchDesc) return false;
    }

    return true;
  });
});

const counts = computed(() => ({
  all: props.pipelines.length,
  running: props.pipelines.filter(enEjecucion).length,
  success: props.pipelines.filter((p) => p.estado === "success").length,
  has_issues: props.pipelines.filter(tieneProblema).length,
}));

const filterTabs = computed(() => [
  { label: "Todos", value: "all", count: counts.value.all },
  { label: "En ejecución", value: "running", count: counts.value.running },
  { label: "Al día", value: "success", count: counts.value.success },
  {
    label: "Con problemas",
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
              :variant="viewMode === 'table' ? 'soft' : 'outline'"
              color="neutral"
              icon="i-lucide-list"
              aria-label="Vista de lista / tabla"
              class="cursor-pointer"
              @click="viewMode = 'table'"
            />
          </UTooltip>

          <UTooltip text="Vista en Tarjetas">
            <UButton
              size="xs"
              :variant="viewMode === 'cards' ? 'soft' : 'outline'"
              color="neutral"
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
        class="hidden md:block"
        :pipelines="filteredPipelines"
        @accion="(tipo, proceso) => emit('accion', tipo, proceso)"
      />

      <!-- Vista 2: Tarjetas -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4" :class="{ 'md:hidden': viewMode === 'table' }">
        <EtlPipelineCard
          v-for="p in filteredPipelines"
          :key="p.id"
          :proceso="p"
        @accion="(tipo, proceso) => emit('accion', tipo, proceso)"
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
