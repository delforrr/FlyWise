<script setup lang="ts">
import { useMediaQuery } from "@vueuse/core";
import type { Punto } from "../types/turismo";

/**
 * «Dónde queda» como un botón chico junto al país: el mini mapa se abre al pasar el
 * puntero (o al tocar, en pantallas sin hover) y así no tapa la foto de la portada.
 */
defineProps<{ centro: Punto; ciudad: string; pais: string }>();

const conHover = useMediaQuery("(hover: hover)");
</script>

<template>
  <UPopover
    :mode="conHover ? 'hover' : 'click'"
    :open-delay="120"
    :close-delay="120"
    :content="{ side: 'top', align: 'start', sideOffset: 8 }"
  >
    <button
      type="button"
      class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs ring-1 ring-current/30 transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
    >
      <UIcon name="i-lucide-map-pin" class="size-3.5" aria-hidden="true" />
      Ver ubicación
    </button>
    <template #content>
      <figure class="w-72 p-1.5">
        <div class="h-44 overflow-hidden rounded-lg">
          <ClientOnly>
            <MiniMapaUbicacion :centro="centro" />
          </ClientOnly>
        </div>
        <figcaption class="px-1 pt-1.5 text-xs text-text-muted">{{ ciudad }}, {{ pais }}</figcaption>
      </figure>
    </template>
  </UPopover>
</template>
