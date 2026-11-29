<script setup lang="ts">
import { useShortcuts } from "~/features/mapa-vuelos/composables/useShortcuts";
import type { GlobalMapFilter } from '~/features/mapa-vuelos/composables/useGlobalMap';
import { useFiltroPuntualidad } from '~/features/mapa-vuelos/composables/useFiltroPuntualidad';

useSeoMeta({
  title: "FlyWise — Explorador Global de Rutas y Puntualidad",
  description:
    "Exploración de rutas del catálogo histórico; la puntualidad se muestra solo cuando hay datos operativos.",
});

const { loadRoutes } = useCatalog();
const { selectedOrigin, selectedDestination, clearSelection } = useFlightSelection();
const globalMap = useGlobalMap();
const { filtro, recarga } = useFiltroPuntualidad();
const hasSelection = computed(() => Boolean(selectedOrigin.value || selectedDestination.value));
// La puntualidad llega con cada lectura: cambiar el filtro vuelve a leer la vista actual.
watch([() => filtro.value.periodo, () => filtro.value.aerolineaId, recarga], () => {
  if (hasSelection.value) void loadRoutes(selectedOrigin.value, selectedDestination.value);
  else void globalMap.reload();
});
let applying = false;
onMounted(() => {
  if (hasSelection.value) void loadRoutes(selectedOrigin.value, selectedDestination.value);
  else { globalMap.isOpen.value = true; void globalMap.load(); }
});
onUnmounted(() => { globalMap.isOpen.value = false; });
watch([selectedOrigin, selectedDestination], ([origen, destino]) => {
  if (origen || destino) { void loadRoutes(origen, destino); return; }
  if (applying) { applying = false; return; }
  globalMap.isOpen.value = true;
  void globalMap.load();
});
function applyGlobalFilters(next: GlobalMapFilter) {
  applying = hasSelection.value;
  globalMap.filter.value = next;
  clearSelection();
  globalMap.isOpen.value = false;
  void globalMap.load();
}
/** Con conexiones a la vista se reintenta sin vaciarlas; solo una vista vacía se vuelve a cargar y encuadrar. */
function reintentarGlobal() {
  void (globalMap.visibleRoutes.value.length ? globalMap.reload() : globalMap.load());
}
// Inicializar atajos de teclado aeronáuticos del cockpit
useShortcuts();
</script>

<template>
  <div class="relative h-screen w-screen overflow-hidden bg-background">
    <GlobalMapFilters @apply="applyGlobalFilters" />
    <ResumenPuntualidadMapa
      v-if="!hasSelection"
      class="absolute z-20 inset-x-3 bottom-24 md:bottom-5 md:left-6 md:right-auto md:w-80"
      :rutas="globalMap.visibleRoutes.value"
      :cargando="globalMap.loading.value"
      :error="globalMap.error.value"
      @cambiar-filtros="globalMap.isOpen.value = true"
      @reintentar="reintentarGlobal"
    />
    <!-- 1. Capa Base: Canvas WebGL MapLibre GL + Deck.gl -->
    <div class="absolute inset-0 z-0">
      <ClientOnly>
        <FlightMap />
      </ClientOnly>
    </div>

    <!-- 2. Capa Superior: Interfaz HUD y Header (Flotante) -->
    <div class="relative z-10 h-full w-full flex flex-col pointer-events-none">
      <div class="pointer-events-auto">
        <AppHeader :has-controls="true" :has-login="true" />
      </div>

      <main
        class="relative flex-1 overflow-hidden p-3 sm:p-6 pointer-events-none"
      >
        <!-- Panel Flotante de Resultados de Rutas / Desglose de Aerolíneas -->
        <RouteResults />

        <!-- HUD de Controles y Leyenda de Confiabilidad -->
        <HudWrapper />

        <!-- Drawer y Trigger de Búsqueda Móvil -->
        <MobileSearchDrawer />
      </main>
    </div>

    <!-- 3. Tooltip Refractivo Flotante (Picking sobre arcos y aeropuertos) -->
    <ClientOnly>
      <MapTooltip />
    </ClientOnly>
  </div>
</template>
