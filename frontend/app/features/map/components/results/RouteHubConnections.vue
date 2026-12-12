<script setup lang="ts">
import { formatearDistancia } from "~/shared/utils/formato";
import { computed, ref } from "vue";
import type { FlightRoute } from "~/shared/types/route";
import {
  coincideBusquedaConexion,
  enFiltroConexion,
  ordenarConexiones,
  type FiltroConexion,
  type OrdenConexion,
} from "../../utils/conexionesHub";
import RouteHubConnectionRow from "./RouteHubConnectionRow.vue";

const props = defineProps<{
  selectedOrigin?: string | null;
  rutas: FlightRoute[];
}>();

const emit = defineEmits<{
  selectDestination: [iata: string];
}>();

const activeFilter = ref<FiltroConexion>("all");
const searchQuery = ref("");
const sortBy = ref<OrdenConexion>("otp-desc");

const highOtpCount = computed(() => props.rutas.filter(r => enFiltroConexion(r, "high")).length);
const delayedOtpCount = computed(() => props.rutas.filter(r => enFiltroConexion(r, "delayed")).length);

const maxDistanceKm = computed(() => {
  if (props.rutas.length === 0) return 0;
  return Math.max(...props.rutas.map((r) => r.distanciaKm));
});

const sortOptions = [
  { label: "Mayor Puntualidad", value: "otp-desc" },
  { label: "Menor Cancelación", value: "cancel-asc" },
  { label: "Menor Demora", value: "demora-asc" },
  { label: "Mayor Distancia", value: "dist-desc" },
  { label: "Menor Distancia", value: "dist-asc" },
  { label: "Destino A-Z", value: "ciudad-asc" },
];

const filterTabs = computed(() => [
  { value: "all", label: "Todas", badge: props.rutas.length },
  { value: "high", label: "Alta puntualidad", badge: highOtpCount.value },
  ...(delayedOtpCount.value > 0 ? [{ value: "delayed", label: "Con demoras", badge: delayedOtpCount.value }] : []),
]);

const filteredRoutes = computed(() => ordenarConexiones(
  props.rutas.filter(r => enFiltroConexion(r, activeFilter.value) && coincideBusquedaConexion(r, searchQuery.value, props.selectedOrigin)),
  sortBy.value,
  props.selectedOrigin,
));

function resetFilters() {
  activeFilter.value = "all";
  searchQuery.value = "";
  sortBy.value = "otp-desc";
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <!-- 1. Tarjetas KPI Ejecutivas del Hub con UCard nativo -->
    <div class="grid grid-cols-2 gap-2 font-mono">
      <UCard
        variant="subtle"
        :ui="{
          body: 'p-2 sm:p-2.5 flex flex-col items-center justify-center text-center',
        }"
        class="bg-surface-base/60 dark:bg-surface-elevated/40 border border-border-subtle/50 shadow-xs"
      >
        <span class="text-4xs uppercase tracking-wider text-text-dim">
          Conexiones
        </span>
        <span
          class="text-xs font-bold font-mono text-primary tabular-nums mt-0.5"
        >
          {{ rutas.length }} rutas
        </span>
      </UCard>

      <UCard
        variant="subtle"
        :ui="{
          body: 'p-2 sm:p-2.5 flex flex-col items-center justify-center text-center',
        }"
        class="bg-surface-base/60 dark:bg-surface-elevated/40 border border-border-subtle/50 shadow-xs"
      >
        <span class="text-4xs uppercase tracking-wider text-text-dim">
          Ruta Más Larga
        </span>
        <span
          class="text-xs font-bold font-mono text-text-main tabular-nums mt-0.5"
        >
          {{ formatearDistancia(maxDistanceKm) }}
        </span>
      </UCard>
    </div>

    <!-- 2. Encabezado con contador y controles de filtrado -->
    <div class="flex flex-col gap-2 pb-2 border-b border-border-subtle/50">
      <!-- Fila Superior: Título / Conteo y badge de acción -->
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-1.5">
          <UIcon name="i-lucide-network" class="w-3.5 h-3.5 text-primary" />
          <span
            class="inline-flex items-center gap-1 font-mono text-3xs uppercase tracking-wider text-text-dim"
          >
            Rutas Conectadas:
          </span>
          <UBadge
            color="primary"
            variant="subtle"
            size="xs"
            class="font-mono tabular-nums"
          >
            {{ filteredRoutes.length }} / {{ rutas.length }}
          </UBadge>
        </div>

        <span class="text-3xs font-mono text-text-dim">
          Elegí una para ver el detalle
        </span>
      </div>

      <!-- Buscador de destino instantáneo con UInput de Nuxt UI -->
      <UInput
        v-model="searchQuery"
        icon="i-lucide-search"
        placeholder="Buscar por destino, ciudad o aerolínea..."
        aria-label="Filtrar rutas por destino, ciudad o aerolínea"
        size="xs"
        class="w-full font-mono text-xs"
      >
        <template v-if="searchQuery" #trailing>
          <UButton
            icon="i-lucide-x"
            variant="ghost"
            size="xs"
            aria-label="Limpiar búsqueda"
            class="text-text-dim hover:text-text-main p-0.5 cursor-pointer"
            @click="searchQuery = ''"
          />
        </template>
      </UInput>

      <!-- Pestañas de Filtro Rápido y Selector de Orden con Componentes Nativos -->
      <div class="flex items-center justify-between gap-2 flex-wrap">
        <!-- Filtros por confiabilidad con UTabs nativo -->
        <UTabs
          v-model="activeFilter"
          :items="filterTabs"
          size="xs"
          class="w-auto"
        />

        <!-- Selector de Ordenamiento Rápido con USelect nativo -->
        <div
          class="flex items-center gap-1.5 text-3xs font-mono text-text-muted"
        >
          <span class="text-text-dim hidden sm:inline">Orden:</span>
          <USelect
            v-model="sortBy"
            :items="sortOptions"
            value-key="value"
            size="xs"
            class="w-44 font-mono text-xs"
            aria-label="Criterio de ordenamiento"
          />
        </div>
      </div>
    </div>

    <!-- 3. Lista de rutas conectadas o Empty State -->
    <div v-if="filteredRoutes.length > 0" class="flex flex-col gap-2.5">
      <RouteHubConnectionRow
        v-for="ruta in filteredRoutes"
        :key="ruta.id"
        :ruta="ruta"
        :hub-id="selectedOrigin"
        @select="emit('selectDestination', $event)"
      />
    </div>

    <UEmpty
      v-else
      variant="subtle"
      size="sm"
      icon="i-lucide-filter-x"
      title="Sin rutas con los filtros aplicados"
      description="No encontramos conexiones que coincidan con la búsqueda o filtro activo."
      :actions="[{ icon: 'i-lucide-rotate-ccw', label: 'Restablecer filtros', color: 'neutral', variant: 'outline', size: 'xs', onClick: resetFilters }]"
    />
  </div>
</template>
