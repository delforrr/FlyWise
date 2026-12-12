<script setup lang="ts">
import { computed } from "vue";
import { useMapPerformance } from "../../composables/useMapPerformance";

const performance = useMapPerformance();
const { hoveredEntity } = useFlightSelection();

const routeData = computed(() => (hoveredEntity.value?.tipo === "route" ? hoveredEntity.value.data : null));
const airportData = computed(() => (hoveredEntity.value?.tipo === "airport" ? hoveredEntity.value.data : null));

// Parámetros de colisión y márgenes de seguridad para pantalla
const TOOLTIP_WIDTH = 288;
const TOOLTIP_HEIGHT = 240;
const CURSOR_OFFSET = 16;
const SCREEN_MARGIN = 12;

// Posicionamiento inteligente con prevención de desborde y clipping en bordes
const tooltipStyle = computed(() => {
  if (!hoveredEntity.value) return { display: "none" };

  const x = hoveredEntity.value.x;
  const y = hoveredEntity.value.y;

  const winWidth = typeof window !== "undefined" ? window.innerWidth : 1024;
  const winHeight = typeof window !== "undefined" ? window.innerHeight : 768;

  // Eje X: ubicar a la derecha; si colisiona con el borde derecho, invertir a la izquierda
  let targetX = x + CURSOR_OFFSET;
  if (targetX + TOOLTIP_WIDTH > winWidth - SCREEN_MARGIN) {
    targetX = x - TOOLTIP_WIDTH - CURSOR_OFFSET;
  }
  const minX = SCREEN_MARGIN;
  const maxX = Math.max(minX, winWidth - TOOLTIP_WIDTH - SCREEN_MARGIN);
  targetX = Math.min(Math.max(targetX, minX), maxX);

  // Eje Y: ubicar debajo; si colisiona con el borde inferior, invertir hacia arriba
  const tooltipHeight = routeData.value?.puntualidad.periodo ? 280 : TOOLTIP_HEIGHT;
  let targetY = y + CURSOR_OFFSET;
  if (targetY + tooltipHeight > winHeight - SCREEN_MARGIN) {
    targetY = y - tooltipHeight - CURSOR_OFFSET;
  }
  const minY = SCREEN_MARGIN;
  const maxY = Math.max(minY, winHeight - tooltipHeight - SCREEN_MARGIN);
  targetY = Math.min(Math.max(targetY, minY), maxY);

  return {
    transform: `translate3d(${Math.round(targetX)}px, ${Math.round(targetY)}px, 0)`,
  };
});
</script>

<template>
  <Transition
    enter-active-class="transition-opacity duration-150 ease-out"
    leave-active-class="transition-opacity duration-100 ease-in"
    enter-from-class="opacity-0"
    leave-to-class="opacity-0"
  >
    <div
      v-if="performance.enableTooltips.value && hoveredEntity"
      :style="tooltipStyle"
      class="fixed top-0 left-0 z-50 pointer-events-none w-72 p-3 bg-surface-elevated/95 backdrop-blur-xl border border-white/10 dark:border-white/15 shadow-2xl rounded-xl will-change-transform"
    >
      <RouteTooltipContent v-if="routeData" :route="routeData" />
      <AirportTooltipContent v-else-if="airportData" :airport="airportData" />
    </div>
  </Transition>
</template>
