<script setup lang="ts">
import { useIntercambioAeropuertos } from "../../composables/useIntercambioAeropuertos";
import { useCatalog } from "~/features/map/composables/useCatalog";
const { aeropuertos, rememberAirport } = useCatalog();

const {
  selectedOrigin,
  selectedDestination,
  clearSelection,
} = useFlightSelection();
const { giro: rotation, intercambiar: swapAirports } = useIntercambioAeropuertos();

const originAirport = computed(() => {
  if (!selectedOrigin.value) return null;
  return aeropuertos.value.find(a => a.id === selectedOrigin.value) ?? null;
});

const destinationAirport = computed(() => {
  if (!selectedDestination.value) return null;
  return (
    aeropuertos.value.find(a => a.id === selectedDestination.value) ?? null
  );
});

</script>

<template>
  <PaperBezel class="max-w-xl" core-class="p-4 sm:p-6">
    <!-- Encabezado de la Consola de Vuelo -->
    <div class="flex flex-col gap-1">
      <div class="flex items-center justify-between">
        <h2
          class="font-display font-bold text-xl sm:text-2xl text-text-main tracking-tight"
        >
          Realizá tu Consulta
        </h2>
      </div>
      <p class="text-xs sm:text-sm text-text-muted">
        Seleccioná un Origen y/o Destino para auditar una ruta de preferencia.
        Opcionalmente podés proceder para seleccionarla en el mapa global.
      </p>
    </div>

    <USeparator size="sm" class="my-3 sm:my-4 opacity-75" />

    <!-- Barra de acciones rápidas en Móvil -->
    <div class="flex sm:hidden items-center justify-end gap-2 my-1.5">
      <UButton
        variant="subtle"
        size="xs"
        class="rounded-lg text-primary hover:text-primary hover:bg-surface-accent px-2.5 py-1 gap-1.5 text-xs font-semibold"
        aria-label="Invertir origen y destino"
        @click="swapAirports"
      >
        <UIcon
          name="i-lucide-arrow-up-down"
          class="size-3.5 transition-transform duration-300 shrink-0"
          :style="{ transform: `rotate(${rotation}deg)` }"
        />
        <span>Invertir</span>
      </UButton>

      <UButton
        icon="i-lucide-rotate-ccw"
        variant="subtle"
        size="xs"
        class="rounded-lg text-text-muted hover:text-primary hover:bg-surface-accent px-2.5 py-1 gap-1 text-xs font-medium"
        aria-label="Limpiar selección"
        label="Limpiar"
        @click="clearSelection"
      />
    </div>

    <!-- Módulos de Entrada Origen / Destino -->
    <div class="flex flex-row items-center gap-2 sm:gap-3 my-2 sm:my-3">
      <div class="flex flex-col flex-1 gap-5 min-w-0">
        <InputCard
          type="origen"
          :iata="originAirport?.codigoIata"
          :airport="originAirport"
        >
          <SelectorAeropuerto
            v-model="selectedOrigin"
            :conocidos="aeropuertos"
            mode="hero"
            placeholder="Desde: Aeropuerto, IATA o Ciudad"
            @elegido="rememberAirport"
          />
        </InputCard>

        <!-- Boton de invertir -->
        <div class="hidden sm:block mx-auto shrink-0">
          <UButton
            variant="subtle"
            size="lg"
            class="rounded-2xl shrink-0 size-11 sm:size-12 text-primary hover:text-primary hover:bg-surface-accent transition-all duration-300 shadow-2xs border border-border-subtle/80 justify-center items-center active:scale-[0.95]"
            aria-label="Invertir origen y destino"
            title="Invertir origen y destino"
            @click="swapAirports"
          >
            <UIcon
              name="i-lucide-arrow-up-down"
              class="size-5 transition-transform duration-300"
              :style="{ transform: `rotate(${rotation}deg)` }"
            />
          </UButton>
        </div>

        <InputCard
          type="destino"
          :iata="destinationAirport?.codigoIata"
          :airport="destinationAirport"
        >
          <SelectorAeropuerto
            v-model="selectedDestination"
            :conocidos="aeropuertos"
            mode="hero"
            placeholder="Hacia: Aeropuerto, IATA o Ciudad"
            @elegido="rememberAirport"
          />
        </InputCard>
      </div>
    </div>

    <!-- Período de la puntualidad -->
    <div class="mt-4 sm:mt-5">
      <SelectorMes variante="hero" />
    </div>

    <!-- Botón principal -->
    <div class="mt-4 sm:mt-5">
      <NuxtLink
        to="/explorar"
        class="group w-full h-13 sm:h-14 px-5 sm:px-6 rounded-2xl flex items-center justify-between text-base sm:text-lg font-semibold bg-linear-to-r from-secondary to-primary text-white shadow-lg hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer"
      >
        <div class="flex items-center gap-2.5">
          <UIcon name="i-lucide-search" class="size-5 text-white/90" />
          <span v-if="selectedOrigin || selectedDestination"
            >Analizar Ruta</span
          >
          <span v-else>Analizar Rutas Globales</span>
        </div>
      </NuxtLink>
    </div>

    <USeparator size="sm" class="my-3 sm:my-4 opacity-75" />
  </PaperBezel>
</template>
