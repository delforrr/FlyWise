<script setup lang="ts">
import { useIntercambioAeropuertos } from "../../composables/useIntercambioAeropuertos";
const {
  selectedOrigin,
  selectedDestination,
  routeSearchStatus,
  matchingRoutes,
  clearSelection,
  triggerFit,
} = useFlightSelection();
const { giro: rotation, intercambiar: swapAirports } = useIntercambioAeropuertos();
const { aeropuertos, rememberAirport } = useCatalog();

// Con una sola ruta el contador no aporta nada: solo se muestra si hay varias.
const mostrarContador = computed(() =>
  routeSearchStatus.value === "success"
  && !!(selectedOrigin.value || selectedDestination.value)
  && matchingRoutes.value.length > 1);

function handleSearch() {
  triggerFit();
}
</script>

<template>
  <HudContainer
    variant="pill"
    class="flex items-center w-full max-w-3xl gap-1 sm:gap-1.5 lg:gap-2 flex-nowrap px-2 sm:px-2.5 lg:px-3 py-1.5 min-w-0 mx-auto"
  >
    <!-- Selector Origen -->
    <SelectorAeropuerto
      v-model="selectedOrigin"
      :conocidos="aeropuertos"
      mode="hud"
      placeholder="Origen"
      icon="i-lucide-plane-takeoff"
      @elegido="rememberAirport"
    />

    <!-- Botón Intercambiar Origen / Destino -->
    <UButton
      icon="i-lucide-arrow-left-right"
      variant="ghost"
      size="xs"
      class="rounded-full shrink-0 text-primary/80 hover:text-primary hover:bg-surface-card transition-transform duration-300"
      :style="{ transform: `rotate(${rotation}deg)` }"
      aria-label="Invertir origen y destino"
      title="Invertir origen y destino"
      @click="swapAirports"
    />

    <!-- Selector Destino -->
    <SelectorAeropuerto
      v-model="selectedDestination"
      :conocidos="aeropuertos"
      mode="hud"
      placeholder="Destino"
      icon="i-lucide-plane-landing"
      @elegido="rememberAirport"
    />

    <USeparator orientation="vertical" class="h-4 shrink-0" size="sm" />

    <!-- Mes del viaje: mismo filtro que el mapa y la bienvenida -->
    <SelectorMesViaje variante="hud" />

    <USeparator
      v-if="mostrarContador"
      orientation="vertical"
      class="h-4 hidden xl:block shrink-0 mx-1 sm:mx-2"
      size="sm"
    />

    <!-- Contador de Rutas Coincidentes (si hay filtro activo) -->
    <RouteCounterBadge
      v-if="mostrarContador"
      :count="matchingRoutes.length"
      class="hidden xl:inline-flex shrink-0"
    />

    <!-- Botón de Búsqueda / Encuadre HUD -->
    <UButton
      icon="i-lucide-locate"
      size="sm"
      class="rounded-xl shrink-0 px-2 sm:px-3 shadow-md bg-linear-to-r from-secondary to-primary text-white hover:brightness-105 active:scale-95 transition-all"
      aria-label="Buscar vuelo y centrar cámara"
      title="Centrar en mapa"
      @click="handleSearch"
    />

    <!-- Botón Limpiar si hay selección -->
    <UButton
      v-if="selectedOrigin || selectedDestination"
      icon="i-lucide-x"
      variant="ghost"
      size="xs"
      class="text-text-muted hover:text-text-main hover:bg-surface-accent rounded-full shrink-0"
      title="Limpiar búsqueda"
      aria-label="Limpiar búsqueda"
      @click="clearSelection"
    />
  </HudContainer>
</template>
