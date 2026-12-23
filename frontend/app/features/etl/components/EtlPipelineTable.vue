<script setup lang="ts">
import { formatearCantidad, formatearFechaHora } from "~/shared/utils/formato";
import { computed } from "vue";
import { usePaginaPorFiltro } from "~/shared/composables/usePaginaPorFiltro";
import type { TableColumn } from "@nuxt/ui";
import type { ProcesoEtl } from "../types/etl";
import AccionesFuente from "./AccionesFuente.vue";
import { rutaFuente } from "../utils/accionFuente";
import { filasConErrores } from "../utils/resumenFilas";
import type { AccionFuente } from "../utils/accionFuente";
import EtlEstadoBadge from "./EtlEstadoBadge.vue";
import { estadoVisible } from "../utils/estadoEtl";

interface Props {
  pipelines: ProcesoEtl[];
}

const props = defineProps<Props>();

const emit = defineEmits<{ accion: [tipo: AccionFuente, proceso: ProcesoEtl] }>();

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
  { id: "ultima", header: "Última carga" },
  { id: "proxima", header: "Programación" },
  { id: "actions", header: "" },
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
            <NuxtLink :to="rutaFuente(row.original)" class="block truncate text-sm font-medium text-text-main underline-offset-4 hover:underline">
              {{ row.original.nombre }}
            </NuxtLink>
            <span class="text-xs text-text-muted block truncate">
              {{ row.original.proveedor }}
            </span>
          </div>
        </div>
      </template>

      <!-- 2. Estado -->
      <template #estado-cell="{ row }">
        <EtlEstadoBadge :estado="estadoVisible(row.original)" />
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
          <div class="flex items-center justify-between text-xs">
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
        <span v-else-if="row.original.estado === 'espera'" class="flex items-center gap-1 text-xs text-warning">
          <UIcon name="i-lucide-hourglass" class="size-3.5 shrink-0" />
          Sigue el {{ formatearFechaHora(row.original.esperaCuotaHasta) }}
        </span>
        <span
          v-else-if="row.original.estado === 'success'"
          class="text-xs text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1"
        >
          <UIcon name="i-lucide-check" class="w-3.5 h-3.5" />
          Completa
        </span>
        <span v-else-if="row.original.estado === 'advertencia'" class="text-xs text-warning">
          {{ formatearCantidad(filasConErrores(row.original)) }} filas con errores
        </span>
        <span v-else-if="row.original.estado === 'error'" class="text-xs text-error">
          La carga falló
        </span>
        <span v-else class="text-xs text-text-dim">
          Pendiente
        </span>
      </template>

      <template #ultima-cell="{ row }">
        <span v-if="row.original.lastRunAt" class="tabular-nums">{{ formatearFechaHora(row.original.lastRunAt) }}</span>
        <span v-else class="text-text-dim">Nunca se cargó</span>
      </template>

      <template #proxima-cell="{ row }">
        <span class="text-text-muted">{{ row.original.pausado ? "Pausada" : row.original.scheduleDescription }}</span>
      </template>

      <template #actions-cell="{ row }">
        <AccionesFuente :proceso="row.original" @accion="(tipo, proceso) => emit('accion', tipo, proceso)" />
      </template>
    </UTable>

    <!-- Paginación reactiva Nuxt UI -->
    <div
      v-if="pipelines.length > itemsPerPage"
      class="p-3 border-t border-border-subtle flex flex-col sm:flex-row items-center justify-between gap-3 text-xs bg-surface-card"
    >
      <span class="text-text-muted text-xs">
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
