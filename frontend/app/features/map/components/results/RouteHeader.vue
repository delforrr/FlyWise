<script setup lang="ts">
import { useCountryLocale } from '~/shared/composables/useCountryLocale';
import { computed } from "vue";
import type { Aeropuerto } from "~/shared/types/airport";
import { formatearCoordenadas, formatearDistancia } from "~/shared/utils/formato";
const { countryName } = useCountryLocale();

defineProps<{
  selectedOrigin?: string | null;
  selectedDestination?: string | null;
  originAirport: Aeropuerto | null;
  destinationAirport: Aeropuerto | null;
  matchingCount?: number;
  isCollapsed: boolean;
}>();

const emit = defineEmits<{
  toggleCollapse: [];
  close: [];
  openSearch: [];
  backToHub: [];
}>();

// Distance comes from the selected route's PostGIS query.
const { selectedRouteData } = useFlightSelection();
const distanciaKm = computed(() => selectedRouteData.value?.distanciaKm ?? null);
</script>

<template>
  <div
    class="flex flex-col items-stretch p-3 border-b border-border-subtle bg-surface-card/85 dark:bg-surface-base/85 backdrop-blur-md"
  >
    <div class="flex items-start justify-between gap-2 w-full">
      <div class="min-w-0">
        <div class="flex items-center gap-2 flex-wrap">
          <h3 class="text-base font-bold text-text-main flex items-center gap-1.5">
            <template v-if="selectedOrigin && selectedDestination">
              <span class="font-mono">{{ originAirport?.iata ?? "Origen" }}</span>
              <UIcon name="i-lucide-arrow-right" class="size-4 text-primary" aria-label="a" />
              <span class="font-mono">{{ destinationAirport?.iata ?? "Destino" }}</span>
            </template>
            <template v-else-if="selectedOrigin">
              Salidas de <span class="font-mono text-primary">{{ originAirport?.iata ?? "Origen" }}</span>
            </template>
            <template v-else>
              Llegadas a <span class="font-mono text-primary">{{ destinationAirport?.iata ?? "Destino" }}</span>
            </template>
          </h3>

          <UButton
            v-if="selectedOrigin && selectedDestination"
            icon="i-lucide-arrow-left"
            variant="subtle"
            color="neutral"
            size="xs"
            class="shrink-0"
            @click="emit('backToHub')"
          >
            Ver salidas de {{ originAirport?.iata ?? "Origen" }}
          </UButton>
        </div>

        <p class="mt-0.5 text-xs text-text-muted leading-snug">
          <template v-if="originAirport && destinationAirport">
            {{ originAirport.ciudad }} a {{ destinationAirport.ciudad }}
          </template>
          <template v-else-if="originAirport">
            {{ originAirport.nombre }}, {{ originAirport.ciudad }},
            {{ countryName(originAirport.pais, originAirport.codigoIsoPais) }}
          </template>
          <template v-else-if="destinationAirport">
            {{ destinationAirport.nombre }}, {{ destinationAirport.ciudad }}
          </template>
        </p>
      </div>

      <!-- Zona de Controles con divisor nítido de 1px -->
      <div
        class="flex items-center gap-1 shrink-0 border-l border-border-subtle/50 pl-2 ml-1"
      >
        <!-- Botón para reabrir drawer de búsqueda en móvil -->
        <UButton
          icon="i-lucide-search"
          variant="ghost"
          size="xs"
          class="text-primary hover:text-primary/80 md:hidden transform-gpu transition-colors duration-150"
          aria-label="Modificar búsqueda"
          title="Modificar búsqueda"
          @click="emit('openSearch')"
        />
        <UButton
          :icon="
            isCollapsed
              ? 'i-lucide-panel-left-open'
              : 'i-lucide-panel-left-close'
          "
          variant="ghost"
          size="xs"
          class="text-text-muted hover:text-text-main transform-gpu transition-colors duration-150"
          :aria-label="
            isCollapsed
              ? 'Expandir panel de resultados'
              : 'Minimizar panel a la izquierda'
          "
          :title="
            isCollapsed ? 'Expandir panel' : 'Minimizar panel a la izquierda'
          "
          @click.stop="emit('toggleCollapse')"
        />
        <UButton
          icon="i-lucide-x"
          variant="ghost"
          size="xs"
          class="text-text-muted hover:text-text-main transform-gpu transition-colors duration-150"
          aria-label="Cerrar resultados y limpiar selección"
          title="Cerrar resultados y limpiar selección"
          @click="emit('close')"
        />
      </div>
    </div>

    <!-- Un dato por columna; sin telemetría decorativa. -->
    <div class="flex flex-wrap items-center gap-x-4 gap-y-1 pt-2 mt-2 border-t border-border-subtle/50 text-2xs text-text-muted font-mono tabular-nums">
      <span v-if="selectedOrigin && selectedDestination && distanciaKm !== null" class="font-semibold text-text-main">
        {{ formatearDistancia(distanciaKm) }}
      </span>
      <span :title="originAirport && destinationAirport ? `Destino: ${formatearCoordenadas(destinationAirport.coordenadas)}` : undefined">
        {{ formatearCoordenadas((originAirport ?? destinationAirport)?.coordenadas) }}
      </span>
      <span v-if="matchingCount !== undefined" class="ml-auto font-sans">
        {{ matchingCount }}
        <template v-if="selectedOrigin && selectedDestination">{{ matchingCount === 1 ? "ruta" : "rutas" }}</template>
        <template v-else>{{ matchingCount === 1 ? "conexión" : "conexiones" }}</template>
      </span>
    </div>
  </div>
</template>
