<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useCatalog } from "~/features/map/composables/useCatalog";
import { useFiltroPuntualidad } from "~/features/map/composables/useFiltroPuntualidad";
import ConexionesConEscala from "./ConexionesConEscala.vue";
const { aeropuertos, loadRoutes } = useCatalog();
const { periodoVigente } = useFiltroPuntualidad();

const {
  selectedOrigin,
  selectedDestination,
  routeSearchStatus,
  matchingRoutes,
  selectedRouteData,
  selectedReturnData,
  openMobileSearch,
  setDestination,
  setOrigin,
  clearSelection,
} = useFlightSelection();

const isExpanded = ref(true);

// Si cambia la selección de aeropuertos, reabrir el drawer automáticamente
watch([selectedOrigin, selectedDestination], ([newOrig, newDest]) => {
  if (newOrig || newDest) {
    isExpanded.value = true;
  }
});

const originAirport = computed(() => {
  if (!selectedOrigin.value) return null;
  return aeropuertos.value.find(a => a.id === selectedOrigin.value) ?? null;
});

const destinationAirport = computed(() => {
  if (!selectedDestination.value) return null;
  return aeropuertos.value.find(a => a.id === selectedDestination.value) ?? null;
});

/** Ficha turística de la ciudad destino; `origen` destaca el par en «Llegar en avión». */
const enlaceDestino = computed(() => {
  const destino = destinationAirport.value?.codigoIata;
  if (!destino) return null;
  const origen = originAirport.value?.codigoIata;
  return { path: `/destinos/${destino}`, query: origen ? { origen } : {} };
});

/** El tooltip del mapa no admite clics: la ficha del aeropuerto elegido se enlaza acá. */
const enlaceFicha = computed(() => {
  const iata = (originAirport.value ?? destinationAirport.value)?.codigoIata;
  return iata ? `/destinos/${iata}` : null;
});

// Las escalas se ofrecen cuando no hay directo o el directo tiene puntualidad baja.
const mostrarEscalas = computed(() => !selectedRouteData.value
  || selectedRouteData.value.puntualidad.resultado.nivel === "BAJA");
const periodoEscalas = computed(() => selectedRouteData.value?.puntualidad.periodo ?? periodoVigente.value);

function handleBackToHub() {
  if (selectedOrigin.value) {
    setDestination(undefined);
  } else if (selectedDestination.value) {
    setOrigin(undefined);
  }
}
</script>

<template>
  <div>
    <!-- 1. Pestaña flotante de re-apertura con UButton nativo -->
    <UButton
      v-if="(selectedOrigin || selectedDestination) && !isExpanded"
      color="neutral"
      variant="outline"
      size="sm"
      icon="i-lucide-panel-left-open"
      class="fixed z-40 top-[calc(var(--header-bottom,4.5rem)+0.75rem)] left-3 md:left-6 pointer-events-auto cursor-pointer bg-surface-card/95 backdrop-blur-xl border-border-subtle/80 hover:border-primary/50 shadow-xl font-mono font-bold text-xs"
      title="Desplegar panel de resultados"
      aria-label="Desplegar panel de resultados"
      @click="isExpanded = true"
    >
      <span v-if="selectedOrigin && selectedDestination" class="tracking-tight">
        {{ originAirport?.iata ?? "Origen" }} ➔ {{ destinationAirport?.iata ?? "Destino" }}
      </span>
      <span v-else class="tracking-tight">
        Hub {{ originAirport?.iata ?? destinationAirport?.iata }}
        <template v-if="routeSearchStatus === 'success'">({{ matchingRoutes.length }})</template>
      </span>
    </UButton>

    <!-- 2. Panel Lateral Izquierdo de Resultados (Contenedor Nativo UCard) -->
    <div
      v-if="(selectedOrigin || selectedDestination) && isExpanded"
      class="fixed z-40 pointer-events-auto select-none bottom-3 inset-x-3 max-h-[85vh] md:max-h-none md:bottom-4 md:top-[calc(var(--header-bottom,5.75rem)+0.75rem)] md:left-6 md:w-130 lg:w-140 xl:w-155 md:max-w-[calc(100vw-32px)] md:h-[calc(100vh-var(--header-bottom,5.75rem)-1.75rem)]"
    >
      <UCard
        variant="subtle"
        :ui="{
          root: 'border-border-subtle/80 bg-surface-card/95 dark:bg-surface-base/92 backdrop-blur-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col h-full',
          header: 'p-0 sm:p-0',
          body: 'p-3.5 sm:p-4 flex flex-col gap-3.5 flex-1 overflow-y-auto hud-scrollable',
        }"
      >
        <template #header>
          <RouteHeader
            :selected-origin="selectedOrigin"
            :selected-destination="selectedDestination"
            :origin-airport="originAirport"
            :destination-airport="destinationAirport"
            :matching-count="routeSearchStatus === 'success' ? matchingRoutes.length : undefined"
            :is-collapsed="!isExpanded"
            @toggle-collapse="isExpanded = false"
            @close="clearSelection"
            @open-search="openMobileSearch"
            @back-to-hub="handleBackToHub"
          />
        </template>

        <p v-if="routeSearchStatus === 'pending'" role="status" class="flex items-center gap-2 py-2 text-sm text-text-muted">
          <UIcon name="i-lucide-loader-circle" class="size-4 motion-safe:animate-spin text-primary" aria-hidden="true" />
          Cargando rutas…
        </p>
        <div v-else-if="routeSearchStatus === 'error'" role="alert" class="flex flex-wrap items-center gap-2 text-sm text-error">
          No se pudieron consultar las rutas.
          <UButton
            size="xs" color="neutral" variant="outline" icon="i-lucide-rotate-cw"
            @click="loadRoutes(selectedOrigin, selectedDestination)"
          >
            Reintentar
          </UButton>
        </div>
        <!-- CASO A: Par Origen - Destino seleccionado -->
        <template v-else-if="selectedOrigin && selectedDestination">
          <!-- Subcaso A.1: Existe la ida, la vuelta o ambas -->
          <template v-if="selectedRouteData || selectedReturnData">
            <h2 v-if="selectedRouteData" class="text-base font-semibold text-text-main">Ida · {{ selectedRouteData.origen.iata }} → {{ selectedRouteData.destino.iata }}</h2>
            <p v-else class="text-sm text-text-muted">Sin ida disponible en el catálogo.</p>
            <RouteDirectCard
              v-if="selectedRouteData"
              :route="selectedRouteData"
            />
            <template v-if="selectedReturnData">
              <h2 class="text-base font-semibold text-text-main">Vuelta · {{ selectedReturnData.origen.iata }} → {{ selectedReturnData.destino.iata }}</h2>
              <RouteDirectCard :route="selectedReturnData" />
            </template>
          </template>

          <!-- Subcaso A.2: Sin rutas coincidentes (Empty State) -->
          <template v-else>
            <UEmpty
              icon="i-lucide-plane"
              title="Sin rutas disponibles"
              variant="naked"
              size="sm"
              class="py-6 text-center"
            >
              <template #description>
                <p class="text-xs text-text-muted max-w-xs mx-auto">
                  No se encontró una oferta directa en el catálogo histórico
                  entre
                  <span class="font-mono font-bold text-text-main">{{ originAirport?.iata ?? "Origen" }}</span>
                  y
                  <span class="font-mono font-bold text-text-main">{{ destinationAirport?.iata ?? "Destino" }}</span
                  >.
                </p>
              </template>

              <template #actions>
                <div class="flex items-center justify-center gap-2 mt-3">
                  <UButton
                    label="Ver salidas de origen"
                    icon="i-lucide-arrow-left"
                    size="xs"
                    variant="subtle"
                    color="primary"
                    @click="setDestination(undefined)"
                  />
                  <UButton
                    label="Limpiar selección"
                    icon="i-lucide-x"
                    size="xs"
                    variant="ghost"
                    color="neutral"
                    @click="clearSelection"
                  />
                </div>
              </template>
            </UEmpty>
          </template>
          <ConexionesConEscala
            v-if="mostrarEscalas"
            :origen-id="selectedOrigin"
            :destino-id="selectedDestination"
            :periodo="periodoEscalas"
            :origen-iata="originAirport?.iata"
            :destino-iata="destinationAirport?.iata"
          />
          <UButton
            v-if="enlaceDestino"
            :to="enlaceDestino"
            icon="i-lucide-compass"
            trailing-icon="i-lucide-arrow-right"
            variant="subtle"
            color="primary"
            size="sm"
            block
            :label="`Explorar destino · ${destinationAirport?.ciudad || destinationAirport?.codigoIata}`"
          />
        </template>

        <!-- CASO B: Un solo aeropuerto seleccionado (Hub multiruta) -->
        <template v-else-if="selectedOrigin || selectedDestination">
          <UButton v-if="enlaceFicha" :to="enlaceFicha" icon="i-lucide-tower-control" variant="subtle" color="neutral" size="sm" block label="Ver ficha" />
          <RouteHubConnections
            v-if="matchingRoutes.length > 0"
            :selected-origin="selectedOrigin"
            :rutas="matchingRoutes"
            @select-destination="setDestination"
          />
          <template v-else>
            <UEmpty
              icon="i-lucide-plane"
              title="Aeropuerto sin rutas activas"
              description="No registramos rutas comerciales conectadas para este aeropuerto."
              variant="naked"
              size="sm"
              class="py-6 text-center"
            >
              <template #actions>
                <div class="flex items-center justify-center gap-2 mt-3">
                  <UButton
                    label="Limpiar selección"
                    icon="i-lucide-x"
                    size="xs"
                    variant="ghost"
                    color="neutral"
                    @click="clearSelection"
                  />
                </div>
              </template>
            </UEmpty>
          </template>
        </template>
      </UCard>
    </div>
  </div>
</template>
