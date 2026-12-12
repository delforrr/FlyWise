<script setup lang="ts">
import { ref, onMounted, onUnmounted, nextTick, watch } from "vue";
import { useResizeObserver } from "@vueuse/core";
import { useMapPerformance } from "../composables/useMapPerformance";
import { CAMARA_INICIAL } from "../utils/camaraMapa";
import { MAP_STYLES } from "~/shared/utils/estiloMapa";
import MapLoadingRadar from "./MapLoadingRadar.vue";

const mapContainer = ref<HTMLDivElement | null>(null);

const {
  initMap,
  destroyMap,
  mapInstance,
  isLoaded,
  falloInicio,
  updateLayers,
  fitRoute,
  fitHub,
  fitGlobal,
  setBaseMapStyle,
  aplicarPerfil,
  currentZoom,
} = useFlightMap();
const performance = useMapPerformance();

const {
  selectedOrigin,
  selectedDestination,
  selectedRouteData,
  matchingRoutes,
  activeRouteId,
  mapFitTrigger,
  clearHoveredEntity,
} = useFlightSelection();

const { aeropuertos } = useCatalog();
const globalMap = useGlobalMap();
const colorMode = useColorMode();

/** Sin selección: las rutas de la vista global si las hay; si no, la cámara inicial. */
function volverAVistaGeneral(): void {
  if (!mapInstance.value) return;
  if (globalMap.visibleRoutes.value.length) return fitGlobal();
  mapInstance.value.flyTo({ ...CAMARA_INICIAL, pitch: performance.allow3D.value ? CAMARA_INICIAL.pitch : 0, duration: 1200 });
}

/** Ruta con ambos extremos, hub con uno solo y vista general sin selección. */
function encuadrarSeleccion(): void {
  if (selectedOrigin.value && selectedDestination.value) fitRoute();
  else if (selectedOrigin.value) fitHub(selectedOrigin.value);
  else if (selectedDestination.value) fitHub(selectedDestination.value);
  else volverAVistaGeneral();
}

// Capas: se redibujan con los datos, la ruta activa y el tema.
watch([aeropuertos, matchingRoutes, globalMap.visibleRoutes], () => { clearHoveredEntity(); updateLayers(); });
watch(activeRouteId, () => updateLayers());
watch(() => colorMode.value, (mode) => {
  setBaseMapStyle(mode === "light" ? MAP_STYLES.light : MAP_STYLES.dark);
  updateLayers();
});

// Perfil de hardware: actualiza el render sin mover la cámara. El zoom solo redibuja al cruzar el umbral de etiquetas.
watch([performance.allow3D, performance.dpr], () => { aplicarPerfil(); updateLayers(); });
watch([performance.enableRadarRings, () => performance.enableLODLabels.value && currentZoom.value < 4], (nuevo, previo) => {
  if (nuevo.some((valor, i) => valor !== previo[i])) updateLayers();
});

// Cámara: elegir un extremo encuadra la selección; quitar uno con el otro vigente deja la cámara quieta.
watch([selectedOrigin, selectedDestination], ([origen, destino], [origenPrevio, destinoPrevio]) => {
  updateLayers();
  if ((origen && origen !== origenPrevio) || (destino && destino !== destinoPrevio)) encuadrarSeleccion();
  else if (!origen && !destino) volverAVistaGeneral();
});
watch([() => selectedRouteData.value?.origen.coordenadas, () => selectedRouteData.value?.destino.coordenadas], ([origen, destino]) => {
  if (origen && destino) fitRoute(origen, destino);
});
watch(mapFitTrigger, encuadrarSeleccion);
watch(globalMap.fitTrigger, () => fitGlobal());
watch(isLoaded, loaded => { if (loaded) fitGlobal(); });

// El canvas WebGL sigue al contenedor, a lo sumo un redimensionado por cuadro.
let resizeRafId: number | null = null;
let initRafId: number | null = null;
useResizeObserver(mapContainer, () => {
  if (resizeRafId !== null) return;
  resizeRafId = requestAnimationFrame(() => {
    resizeRafId = null;
    mapInstance.value?.resize();
  });
});

function iniciar() {
  if (!mapContainer.value) return;
  initMap(mapContainer.value, CAMARA_INICIAL);

  // Redimensionar el canvas inmediatamente y tras el primer cuadro para ajustarlo a las dimensiones reales
  mapInstance.value?.resize();
  initRafId = requestAnimationFrame(() => {
    initRafId = null;
    mapInstance.value?.resize();
  });
}

const reintentar = () => iniciar();

// El contenedor existe tras el primer render en el cliente; se espera un tick por la hidratación.
onMounted(async () => {
  await nextTick();
  iniciar();
});

onUnmounted(() => {
  if (initRafId !== null) cancelAnimationFrame(initRafId);
  if (resizeRafId !== null) cancelAnimationFrame(resizeRafId);
  initRafId = resizeRafId = null;
  destroyMap();
});
</script>

<template>
  <div class="relative w-full h-full overflow-hidden bg-background select-none">
    <!-- Contenedor del Canvas MapLibre GL + Deck.gl -->
    <div
      id="flywise-map-container"
      ref="mapContainer"
      class="absolute inset-0 w-full h-full outline-none"
    />

    <Transition
      enter-active-class="transition-opacity duration-500 ease-out"
      leave-active-class="transition-opacity duration-500 ease-in pointer-events-none"
      enter-from-class="opacity-0"
      leave-to-class="opacity-0"
    >
      <MapLoadingRadar v-if="!isLoaded && !falloInicio" />
    </Transition>
    <div v-if="falloInicio" class="absolute inset-0 grid place-items-center p-6">
      <UEmpty
        icon="i-lucide-map-off"
        title="No se pudo mostrar el mapa"
        description="Tu navegador o dispositivo no admite WebGL, o lo tiene desactivado. La búsqueda de rutas sigue disponible desde el panel."
        :actions="[{ label: 'Reintentar', icon: 'i-lucide-rotate-cw', color: 'neutral', variant: 'outline', onClick: reintentar }]"
      />
    </div>
  </div>
</template>

<style scoped>
#flywise-map-container {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

:deep(.maplibregl-canvas) {
  outline: none;
}
:deep(.maplibregl-map .maplibregl-ctrl-bottom-right) {
  display: none;
}
:deep(.maplibregl-ctrl-bottom-left) {
  margin: 0 0 12px 16px;
  z-index: 20;
}
:deep(.maplibregl-map .maplibregl-ctrl.maplibregl-ctrl-attrib) {
  background-color: var(--hud-panel-bg, rgba(15, 20, 24, 0.75));
  backdrop-filter: blur(8px);
  border: 1px solid var(--color-border-subtle, rgba(255, 255, 255, 0.08));
  border-radius: 6px;
  padding: 2px 6px;
  font-size: 10px;
  color: var(--color-text-muted, #94a3b8);
}
:deep(.maplibregl-map .maplibregl-ctrl.maplibregl-ctrl-attrib a) {
  color: var(--color-text-main, #cbd5e1);
  text-decoration: none;
}
:deep(.maplibregl-map .maplibregl-ctrl.maplibregl-ctrl-attrib a:hover) {
  text-decoration: underline;
}
</style>
