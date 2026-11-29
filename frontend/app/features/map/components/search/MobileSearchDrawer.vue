<script setup lang="ts">
import { useIntercambioAeropuertos } from "../../composables/useIntercambioAeropuertos";
const {
  selectedOrigin,
  selectedDestination,
  routeSearchStatus,
  matchingRoutes,
  isMobileSearchOpen,
  openMobileSearch,
  closeMobileSearch,
  clearSelection,
  triggerFit,
} = useFlightSelection();
const { giro: rotation, intercambiar: swapAirports } = useIntercambioAeropuertos();
const { aeropuertos, rememberAirport } = useCatalog();

function handleSearch() {
  closeMobileSearch();
  nextTick(() => {
    triggerFit();
  });
}
</script>

<template>
  <div>
    <!-- 1. Cápsula de búsqueda flotante en móvil con UButton nativo -->
    <Transition
      enter-active-class="transition duration-300 ease-out"
      leave-active-class="transition duration-200 ease-in"
      enter-from-class="opacity-0 translate-y-6 scale-95"
      leave-to-class="opacity-0 translate-y-6 scale-95"
    >
      <div
        v-if="!selectedOrigin && !selectedDestination"
        class="fixed bottom-4 inset-x-4 z-30 md:hidden pointer-events-auto select-none"
      >
        <UButton
          block
          color="neutral"
          variant="outline"
          size="xl"
          class="w-full bg-surface-elevated/90 backdrop-blur-xl shadow-2xl p-3.5 rounded-2xl flex items-center justify-between gap-3 text-left border-border-subtle/80 hover:border-primary/50 transition-all active:scale-[0.98] cursor-pointer"
          aria-label="Abrir búsqueda de vuelos"
          @click="openMobileSearch"
        >
          <div class="flex items-center gap-3 min-w-0">
            <div
              class="w-9 h-9 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center shrink-0 text-primary"
            >
              <UIcon name="i-lucide-search" class="w-5 h-5" />
            </div>
            <div class="truncate text-left">
              <span class="block text-xs font-semibold text-text-main truncate">
                ¿A dónde querés volar?
              </span>
              <span class="block text-2xs text-text-muted truncate">
                Buscar origen y destino
              </span>
            </div>
          </div>
        </UButton>
      </div>
    </Transition>

    <!-- 2. Drawer -->
    <UDrawer
      v-model:open="isMobileSearchOpen"
      direction="bottom"
      :snap-points="[0.6]"
      :handle="true"
      title="Buscar Vuelo"
      description="Auditoría de puntualidad histórica y conexiones"
      class="md:hidden"
    >
      <template #body>
        <div class="flex flex-col gap-4">
          <!-- Título y Reset -->
          <UButton
            v-if="selectedOrigin && selectedDestination"
            icon="i-lucide-rotate-ccw"
            variant="ghost"
            size="xs"
            label="Limpiar"
            class="text-text-muted hover:text-text-main"
            @click="clearSelection"
          />

          <USeparator size="sm" class="my-3 sm:my-4 opacity-75" />

          <!-- Selectores Origen y Destino -->
          <div class="flex flex-col gap-2.5">
            <TarjetaCampo etiqueta="Aeropuerto de Origen" icono="i-lucide-plane-takeoff">
              <SelectorAeropuerto
                v-model="selectedOrigin"
                :conocidos="aeropuertos"
                mode="hero"
                placeholder="Seleccionar origen (ej. EZE)"
                label="Aeropuerto de Origen"
                @elegido="rememberAirport"
              />
            </TarjetaCampo>

            <!-- Botón Swap Centrado -->
            <div class="flex items-center justify-center -my-1">
              <UButton
                icon="i-lucide-arrow-up-down"
                variant="ghost"
                size="sm"
                class="rounded-full text-primary hover:bg-surface-card transition-transform border border-border-subtle/50"
                :style="{ transform: `rotate(${rotation}deg)` }"
                aria-label="Invertir origen y destino"
                @click="swapAirports"
              />
            </div>

            <TarjetaCampo etiqueta="Aeropuerto de Destino" icono="i-lucide-plane-landing">
              <SelectorAeropuerto
                v-model="selectedDestination"
                :conocidos="aeropuertos"
                mode="hero"
                placeholder="Seleccionar destino (ej. MAD)"
                label="Aeropuerto de Destino"
                @elegido="rememberAirport"
              />
            </TarjetaCampo>
          </div>

          <!-- Mes observado -->
          <div class="flex flex-col gap-1.5">
            <span class="text-2xs font-semibold text-text-muted uppercase tracking-wider">Mes observado</span>
            <SelectorMes variante="hero" />
          </div>

        </div>
      </template>

      <!-- Footer con CTA principal -->
      <template #footer>
        <div class="flex items-center gap-2 w-full pt-1">
          <RouteCounterBadge
            v-if="routeSearchStatus === 'success' && (selectedOrigin || selectedDestination)"
            :count="matchingRoutes.length"
          />
          <UButton
            icon="i-lucide-search"
            block
            size="lg"
            class="flex-1 h-12 rounded-xl font-bold text-sm shadow-lg flex items-center justify-center bg-linear-to-r from-secondary to-primary text-white hover:brightness-105 active:scale-98 transition-all"
            label="Auditar Vuelo y Ver Mapa"
            @click="handleSearch"
          />
        </div>
      </template>
    </UDrawer>
  </div>
</template>
