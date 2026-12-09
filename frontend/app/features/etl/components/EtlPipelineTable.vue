<script setup lang="ts">
import { formatearCantidad } from "~/shared/utils/formato";
import { computed } from "vue";
import { usePaginaPorFiltro } from "~/shared/composables/usePaginaPorFiltro";
import type { TableColumn } from "@nuxt/ui";
import type { ProcesoEtl } from "../types/etl";
import EtlEstadoBadge from "./EtlEstadoBadge.vue";

interface Props {
  pipelines: ProcesoEtl[];
}

const props = defineProps<Props>();

const emit = defineEmits<{
  "view-discarded": [proceso: ProcesoEtl];
  "view-detail": [proceso: ProcesoEtl];
}>();

const itemsPerPage = 10;
// Otro conjunto de procesos (filtro) vuelve a la primera página; un refresco de los mismos la conserva.
const page = usePaginaPorFiltro(
  () => props.pipelines.map((p) => p.id),
  () => Math.max(1, Math.ceil(props.pipelines.length / itemsPerPage)),
);

const paginatedPipelines = computed(() => {
  const start = (page.value - 1) * itemsPerPage;
  return props.pipelines.slice(start, start + itemsPerPage);
});

const columns: TableColumn<ProcesoEtl>[] = [
  {
    accessorKey: "nombre",
    id: "nombre",
    header: "Fuente",
  },
  {
    accessorKey: "estado",
    id: "estado",
    header: "Estado",
  },
  {
    id: "health",
    header: "Resultado",
  },
  {
    id: "actions",
    header: "Detalle",
  },
];
</script>

<template>
  <div
    class="rounded-xl border border-border-subtle bg-surface-card overflow-hidden shadow-xs"
  >
    <UTable
      :data="paginatedPipelines"
      :columns="columns"
      class="w-full text-xs font-sans"
    >
      <!-- 1. Fuente / Dataset -->
      <template #nombre-cell="{ row }">
        <div class="flex items-center gap-2.5 min-w-48 py-1">
          <div
            class="w-8 h-8 rounded-lg bg-surface-accent border border-border-subtle flex items-center justify-center text-primary shrink-0"
          >
            <UIcon :name="row.original.icon" class="w-4 h-4" />
          </div>
          <div class="min-w-0">
            <span class="font-bold text-text-main block truncate text-xs">
              {{ row.original.nombre }}
            </span>
            <span class="text-2xs text-text-muted block truncate font-mono">
              {{ row.original.proveedor }}
            </span>
          </div>
        </div>
      </template>

      <!-- 2. Estado -->
      <template #estado-cell="{ row }">
        <EtlEstadoBadge :estado="row.original.estado" />
      </template>

      <!-- 3. Salud / Progreso -->
      <template #health-cell="{ row }">
        <div
          v-if="
            row.original.estado === 'running' ||
            row.original.estado === 'pausado'
          "
          class="space-y-1 min-w-28"
        >
          <div class="flex items-center justify-between text-2xs font-mono">
            <span class="text-text-muted">Avance</span>
            <span class="font-bold text-text-main tabular-nums">
              {{ row.original.progressPercent === null ? "Total pendiente" : `${row.original.progressPercent}%` }}
            </span>
          </div>
          <UProgress
            :model-value="row.original.progressPercent"
            size="xs"
            color="primary"
            class="h-1 rounded-full"
          />
        </div>
        <span
          v-else-if="row.original.estado === 'success'"
          class="text-2xs font-mono text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1"
        >
          <UIcon name="i-lucide-check" class="w-3.5 h-3.5" />
          Completa
        </span>
        <span v-else-if="row.original.estado === 'advertencia'" class="text-2xs text-warning">
          {{ formatearCantidad(row.original.filasDescartadas - (row.original.filasExcluidas ?? 0)) }} filas con errores
        </span>
        <span v-else-if="row.original.estado === 'error'" class="text-2xs text-error">
          La carga falló
        </span>
        <span v-else class="text-2xs font-mono text-text-dim">
          Pendiente
        </span>
      </template>

      <!-- 4. Acciones -->
      <template #actions-cell="{ row }">
        <div class="flex items-center justify-end gap-1.5 font-mono">
          <!-- Botón Ver Detalle (Métricas de filas, última sync y próxima programada) -->
          <UButton
            size="xs"
            variant="ghost"
            color="neutral"
            icon="i-lucide-eye"
            title="Ver detalle del proceso"
            aria-label="Ver detalle del proceso"
            class="cursor-pointer hover:bg-surface-accent"
            @click="emit('view-detail', row.original)"
          />

          <!-- Botón Auditar Descartes (si existen descartes) -->
          <UButton
            v-if="row.original.filasDescartadas > 0"
            size="xs"
            variant="ghost"
            color="neutral"
            icon="i-lucide-file-text"
            title="Ver descartes"
            aria-label="Ver descartes"
            class="cursor-pointer"
            @click="emit('view-discarded', row.original)"
          />

        </div>
      </template>
    </UTable>

    <!-- Paginación reactiva Nuxt UI -->
    <div
      class="p-3 border-t border-border-subtle flex flex-col sm:flex-row items-center justify-between gap-3 text-xs bg-surface-card"
    >
      <span class="text-text-muted font-mono text-2xs">
        Mostrando
        {{ pipelines.length > 0 ? (page - 1) * itemsPerPage + 1 : 0 }} a
        {{ Math.min(page * itemsPerPage, pipelines.length) }} de
        {{ pipelines.length }} fuentes
      </span>
      <UPagination
        v-model:page="page"
        :total="pipelines.length"
        :items-per-page="itemsPerPage"
      />
    </div>
  </div>
</template>
