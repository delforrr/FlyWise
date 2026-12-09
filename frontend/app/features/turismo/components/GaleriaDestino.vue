<script setup lang="ts">
import { useEventListener } from "@vueuse/core";
import type { ImagenGaleria } from "../types/turismo";

/**
 * Fotos del artículo: una tira que se desliza (con scroll-snap) y un visor a pantalla
 * completa que se recorre con las flechas del teclado. Cada foto lleva su atribución.
 */
const props = defineProps<{ fotos: ImagenGaleria[]; ciudad: string }>();

const abierta = ref<number | null>(null);
const actual = computed(() => (abierta.value === null ? null : props.fotos[abierta.value] ?? null));
const abrir = (indice: number) => (abierta.value = indice);
function mover(paso: number) {
  if (abierta.value === null) return;
  const total = props.fotos.length;
  abierta.value = (abierta.value + paso + total) % total;
}
// En la ventana y no en el visor: al abrir, el foco queda en el botón de cerrar del modal.
useEventListener("keydown", (evento: KeyboardEvent) => {
  if (abierta.value === null) return;
  if (evento.key === "ArrowRight") mover(1);
  if (evento.key === "ArrowLeft") mover(-1);
});
/** Proporción de la miniatura en la tira: todas a la misma altura, cada una con su ancho. */
const proporcion = (foto: ImagenGaleria) =>
  foto.ancho && foto.alto ? `${Math.min(Math.max(foto.ancho / foto.alto, 0.6), 1.8)}` : "1.5";
</script>

<template>
  <div>
    <ul class="galeria -mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-2" aria-label="Fotos de la ciudad">
      <li v-for="(foto, indice) in fotos" :key="foto.url" class="shrink-0 snap-start">
        <button
          type="button"
          class="group relative block h-44 overflow-hidden rounded-2xl bg-surface-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:h-56"
          :style="{ aspectRatio: proporcion(foto) }"
          :aria-label="`Ver foto ${indice + 1} de ${fotos.length}${foto.leyenda ? `: ${foto.leyenda}` : ''}`"
          @click="abrir(indice)"
        >
          <img
            :src="foto.url"
            :width="foto.ancho ?? undefined"
            :height="foto.alto ?? undefined"
            alt=""
            loading="lazy"
            decoding="async"
            class="galeria__foto size-full object-cover"
          >
          <span
            v-if="foto.leyenda"
            class="absolute inset-x-0 bottom-0 line-clamp-2 bg-linear-to-t from-black/75 to-transparent px-3 pb-2 pt-6 text-left text-xs text-white"
          >{{ foto.leyenda }}</span>
        </button>
      </li>
    </ul>

    <UModal
      :open="abierta !== null"
      :title="actual?.leyenda ?? `Fotos de ${ciudad}`"
      :description="`Foto ${(abierta ?? 0) + 1} de ${fotos.length}. Usá las flechas para recorrerlas.`"
      :ui="{ content: 'sm:max-w-5xl' }"
      @update:open="(valor) => { if (!valor) abierta = null; }"
    >
      <template #body>
        <figure v-if="actual" class="space-y-3">
          <div class="relative flex items-center justify-center overflow-hidden rounded-xl bg-neutral-950">
            <img
              :key="actual.url"
              :src="actual.url"
              :width="actual.ancho ?? undefined"
              :height="actual.alto ?? undefined"
              :alt="actual.leyenda ?? `Foto de ${ciudad}`"
              class="galeria__visor max-h-[70svh] w-auto object-contain"
            >
            <UButton
              v-if="fotos.length > 1"
              class="absolute left-2 top-1/2 -translate-y-1/2"
              icon="i-lucide-chevron-left"
              color="neutral"
              variant="solid"
              aria-label="Foto anterior"
              @click="mover(-1)"
            />
            <UButton
              v-if="fotos.length > 1"
              class="absolute right-2 top-1/2 -translate-y-1/2"
              icon="i-lucide-chevron-right"
              color="neutral"
              variant="solid"
              aria-label="Foto siguiente"
              @click="mover(1)"
            />
          </div>
          <figcaption class="text-xs text-text-muted">
            Foto: <a :href="actual.pagina" target="_blank" rel="noopener noreferrer" class="underline">{{ actual.autor ?? "Wikimedia Commons" }}</a>
            <template v-if="actual.licencia">
              ·
              <a v-if="actual.licenciaUrl" :href="actual.licenciaUrl" target="_blank" rel="noopener noreferrer license" class="underline">{{ actual.licencia }}</a>
              <span v-else>{{ actual.licencia }}</span>
            </template>
          </figcaption>
        </figure>
      </template>
    </UModal>
  </div>
</template>

<style scoped>
.galeria {
  scrollbar-width: thin;
}
@media (prefers-reduced-motion: no-preference) {
  .galeria__foto {
    transition: transform 500ms cubic-bezier(0.2, 0.7, 0.2, 1);
  }
  button:hover .galeria__foto,
  button:focus-visible .galeria__foto {
    transform: scale(1.04);
  }
  /* Cambiar de foto en el visor responde a la acción con un fundido corto. */
  .galeria__visor {
    animation: galeria-fundido 220ms ease-out both;
  }
}
@keyframes galeria-fundido {
  from {
    opacity: 0;
  }
}
</style>
