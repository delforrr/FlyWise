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
    <UButton
      color="neutral"
      variant="ghost"
      size="xs"
      icon="i-lucide-map-pin"
      label="Ver ubicación"
      class="rounded-full px-2 py-0.5 font-normal text-inherit ring-1 ring-current/30 hover:bg-white/15"
    />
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
