<script setup lang="ts">
import { usePreferredReducedMotion } from "@vueuse/core";
import type { ItinerarioDestino, ParadaItinerario } from "../types/turismo";

/**
 * Itinerario sugerido: un día por tarjeta, con sus paradas en orden de recorrido. Elegir los
 * días y «Ver en el mapa» lo resuelve la página.
 */
defineProps<{
  itinerario: ItinerarioDestino;
  opciones: readonly number[];
  actualizando?: boolean;
  /** La ficha tiene mapa de atracciones (la guía en español ubica sus listados). */
  conMapa?: boolean;
}>();
const dias = defineModel<number>("dias", { required: true });
const emit = defineEmits<{ "ver-en-mapa": [parada: ParadaItinerario] }>();

// Los días van en fila con desplazamiento horizontal: apilados, cinco días alargaban la
// ficha y separaban el itinerario del mapa. Las flechas avanzan de a una tarjeta.
const carril = ref<HTMLOListElement | null>(null);
const movimientoReducido = usePreferredReducedMotion();
function desplazar(sentido: 1 | -1) {
  const tarjeta = carril.value?.querySelector("li");
  if (!carril.value || !tarjeta) return;
  carril.value.scrollBy({
    left: sentido * (tarjeta.getBoundingClientRect().width + 12),
    behavior: movimientoReducido.value === "reduce" ? "auto" : "smooth",
  });
}

const km = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 });
const distancia = (valor: number) => `${km.format(valor)} km`;
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center gap-2">
      <div class="flex flex-wrap items-center gap-2" role="group" aria-label="Días del viaje">
      <span class="text-sm text-text-muted">Días:</span>
      <UButton
        v-for="opcion in opciones"
        :key="opcion"
        size="xs"
        :color="opcion === dias ? 'primary' : 'neutral'"
        :variant="opcion === dias ? 'solid' : 'outline'"
        :aria-pressed="opcion === dias"
        :label="String(opcion)"
        @click="dias = opcion"
      />
      </div>
      <UIcon v-if="actualizando" name="i-lucide-loader-circle" class="size-4 animate-spin text-text-muted" aria-hidden="true" />
      <div v-if="itinerario.itinerario.length > 1" class="ms-auto flex gap-1">
        <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-chevron-left" aria-label="Día anterior" @click="desplazar(-1)" />
        <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-chevron-right" aria-label="Día siguiente" @click="desplazar(1)" />
      </div>
    </div>
    <p v-if="itinerario.itinerario.length < itinerario.dias" class="text-xs text-text-muted">
      La guía ubica pocas atracciones: alcanzan para {{ itinerario.itinerario.length }} {{ itinerario.itinerario.length === 1 ? "día" : "días" }}.
    </p>

    <ol
      ref="carril"
      tabindex="0"
      aria-label="Días del itinerario; desplazá hacia los costados para ver los demás"
      class="-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-1 px-1 pb-2 focus-visible:outline-2 focus-visible:outline-primary"
      :class="{ 'opacity-60': actualizando }"
      :aria-busy="actualizando"
    >
      <li
        v-for="dia in itinerario.itinerario"
        :key="dia.dia"
        class="w-[min(20rem,85%)] shrink-0 snap-start rounded-xl border border-border-subtle/70 bg-surface-base/60 p-3"
      >
        <h3 class="flex items-baseline justify-between gap-2 text-sm font-semibold text-text-main">
          Día {{ dia.dia }}
          <span v-if="dia.paradas.length > 1" class="text-xs font-normal tabular-nums text-text-muted">{{ distancia(dia.km) }} entre paradas</span>
        </h3>
        <ol class="mt-2 space-y-2">
          <li v-for="(parada, indice) in dia.paradas" :key="parada.nombre" class="flex gap-2.5">
            <span class="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-2xs font-semibold text-primary" aria-hidden="true">{{ indice + 1 }}</span>
            <NuxtImg
              v-if="parada.imagen"
              :src="parada.imagen.url"
              width="48"
              height="48"
              sizes="48px"
              fit="cover"
              alt=""
              loading="lazy"
              decoding="async"
              class="size-12 shrink-0 rounded-md object-cover"
              :title="`Foto: ${parada.imagen.autor ?? 'Wikimedia Commons'}${parada.imagen.licencia ? ` · ${parada.imagen.licencia}` : ''}`"
            />
            <div class="min-w-0 flex-1">
              <p class="text-sm font-medium text-text-main">
                <a v-if="parada.url" :href="parada.url" target="_blank" rel="noopener noreferrer" class="underline-offset-2 hover:text-primary hover:underline">{{ parada.nombre }}<span class="sr-only"> (abre el sitio en otra pestaña)</span></a>
                <template v-else>{{ parada.nombre }}</template>
              </p>
              <p class="text-2xs tabular-nums text-text-muted">
                <template v-if="parada.kmDesdeAnterior !== null">A {{ distancia(parada.kmDesdeAnterior) }} de la anterior</template>
                <template v-else>Primera parada</template>
                <template v-if="parada.popularidad"> · <span :title="`Tiene artículo en ${parada.popularidad} Wikipedias y proyectos hermanos`">popularidad {{ parada.popularidad }}</span></template>
              </p>
              <p v-if="parada.descripcion" class="mt-0.5 line-clamp-2 text-xs text-text-muted">{{ parada.descripcion }}</p>
              <UButton v-if="conMapa" size="xs" variant="link" color="primary" icon="i-lucide-map-pin" label="Ver en el mapa" class="px-0" @click="emit('ver-en-mapa', parada)" />
            </div>
          </li>
        </ol>
      </li>
    </ol>
  </div>
</template>
