<script setup lang="ts">
import { useDebounceFn } from "@vueuse/core";
import { MINIMO_BUSQUEDA_DESTINOS, useIndiceDestinos } from "~/features/turismo/composables/useIndiceDestinos";

definePageMeta({ layout: "contenido" });
useSeoMeta({
  title: "Destinos — FlyWise",
  description: "Guías de viaje, datos prácticos, alertas y vuelos directos de cada ciudad del catálogo.",
});

const { destacados, estadoDestacados, resultados, estadoBusqueda, cargarDestacados, buscar } = useIndiceDestinos();
const termino = ref("");
const buscarDiferido = useDebounceFn((texto: string) => buscar(texto), 250);
watch(termino, (texto) => buscarDiferido(texto));
const buscando = computed(() => termino.value.trim().length >= MINIMO_BUSQUEDA_DESTINOS);
onMounted(cargarDestacados);
</script>

<template>
  <div class="space-y-6">
    <header class="space-y-2">
      <h1 class="font-display text-2xl font-bold text-text-main sm:text-3xl">Destinos</h1>
      <p class="text-sm text-text-muted">Qué ver y hacer, datos prácticos, alertas cercanas y cómo llegar en vuelo directo.</p>
    </header>

    <search>
      <label for="buscar-destino" class="sr-only">Buscar ciudad o código IATA</label>
      <UInput
        id="buscar-destino"
        v-model="termino"
        icon="i-lucide-search"
        size="lg"
        class="w-full sm:max-w-md"
        placeholder="Buscar ciudad o IATA (p. ej. Madrid o EZE)"
        autocomplete="off"
        :loading="estadoBusqueda === 'pending'"
      />
    </search>

    <section v-if="buscando" aria-labelledby="titulo-resultados" aria-live="polite">
      <h2 id="titulo-resultados" class="mb-3 text-sm font-semibold text-text-muted">Resultados</h2>
      <p v-if="estadoBusqueda === 'error'" role="alert" class="text-sm text-error">No se pudo buscar destinos. Probá de nuevo.</p>
      <p v-else-if="estadoBusqueda === 'success' && !resultados.length" class="text-sm text-text-muted">
        Sin destinos para «{{ termino.trim() }}».
      </p>
      <ul v-else class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <li v-for="ciudad in resultados" :key="ciudad.iata"><TarjetaCiudad :ciudad="ciudad" /></li>
      </ul>
    </section>

    <section v-else aria-labelledby="titulo-destacados">
      <h2 id="titulo-destacados" class="mb-3 text-sm font-semibold text-text-muted">Las ciudades más conectadas</h2>
      <div v-if="estadoDestacados === 'pending' || estadoDestacados === 'idle'" role="status" class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <span class="sr-only">Cargando destinos destacados…</span>
        <USkeleton v-for="n in 6" :key="n" class="h-24 rounded-xl" />
      </div>
      <div v-else-if="estadoDestacados === 'error'" role="alert" class="flex items-center gap-3 text-sm text-error">
        No se pudieron cargar los destinos destacados.
        <UButton size="xs" variant="subtle" color="neutral" label="Reintentar" @click="cargarDestacados" />
      </div>
      <p v-else-if="!destacados.length" class="text-sm text-text-muted">Todavía no hay rutas cargadas en el catálogo.</p>
      <ul v-else class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <li v-for="ciudad in destacados" :key="ciudad.iata"><TarjetaCiudad :ciudad="ciudad" /></li>
      </ul>
    </section>
  </div>
</template>
