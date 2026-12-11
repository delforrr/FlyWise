<script setup lang="ts">
import { useEventListener } from "@vueuse/core";
import type { ImagenGaleria } from "../types/turismo";

/**
 * Fotos del artículo: una tira deslizable y un visor que se recorre con flechas, gestos o
 * teclado, ambos con `UCarousel` (Embla). Cada foto lleva su atribución.
 */
const props = defineProps<{ fotos: ImagenGaleria[]; ciudad: string }>();

/** Foto con la que se abrió el visor (null: cerrado) y la que muestra ahora. */
const inicio = ref<number | null>(null);
const vista = ref(0);
const actual = computed(() => (inicio.value === null ? null : props.fotos[vista.value] ?? null));
function abrir(indice: number) {
  vista.value = indice;
  inicio.value = indice;
}
const visor = useTemplateRef<{ emblaApi: { scrollPrev: () => void; scrollNext: () => void } | null }>("visor");
// Al abrir, el foco queda en el botón de cerrar del modal y no dentro del carrusel, que solo
// escucha el teclado con el foco adentro: las flechas se atienden también desde la ventana.
useEventListener("keydown", (evento: KeyboardEvent) => {
  if (inicio.value === null || evento.defaultPrevented) return;
  if (evento.key === "ArrowRight") visor.value?.emblaApi?.scrollNext();
  if (evento.key === "ArrowLeft") visor.value?.emblaApi?.scrollPrev();
});
/** Proporción de la miniatura en la tira: todas a la misma altura, cada una con su ancho. */
const proporcion = (foto: ImagenGaleria) =>
  foto.ancho && foto.alto ? `${Math.min(Math.max(foto.ancho / foto.alto, 0.6), 1.8)}` : "1.5";
</script>

<template>
  <div>
    <UCarousel
      v-slot="{ item: foto, index: indice }"
      :items="fotos"
      align="start"
      drag-free
      :arrows="fotos.length > 2"
      :prev="{ color: 'neutral', variant: 'solid' }"
      :next="{ color: 'neutral', variant: 'solid' }"
      :ui="{ item: 'basis-auto ps-3', container: '-ms-3', prev: 'start-2 sm:start-2 disabled:opacity-0', next: 'end-2 sm:end-2 disabled:opacity-0' }"
      aria-label="Fotos de la ciudad"
    >
      <button
        type="button"
        class="group relative block h-44 overflow-hidden rounded-2xl bg-surface-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:h-56"
        :style="{ aspectRatio: proporcion(foto) }"
        :aria-label="`Ver foto ${indice + 1} de ${fotos.length}${foto.leyenda ? `: ${foto.leyenda}` : ''}`"
        @click="abrir(indice)"
      >
        <NuxtImg
          :src="foto.url"
          width="480"
          sizes="176px sm:224px"
          alt=""
          loading="lazy"
          decoding="async"
          class="galeria__foto size-full object-cover"
        />
        <span
          v-if="foto.leyenda"
          class="absolute inset-x-0 bottom-0 line-clamp-2 bg-linear-to-t from-black/75 to-transparent px-3 pb-2 pt-6 text-left text-xs text-white"
        >{{ foto.leyenda }}</span>
      </button>
    </UCarousel>

    <UModal
      :open="inicio !== null"
      :title="actual?.leyenda ?? `Fotos de ${ciudad}`"
      :description="`Foto ${vista + 1} de ${fotos.length}. Usá las flechas para recorrerlas.`"
      :ui="{ content: 'sm:max-w-5xl' }"
      @update:open="(valor) => { if (!valor) inicio = null; }"
    >
      <template #body>
        <figure class="space-y-3">
          <UCarousel
            ref="visor"
            v-slot="{ item: foto, index: indice }"
            :items="fotos"
            :start-index="inicio ?? 0"
            loop
            :arrows="fotos.length > 1"
            :prev="{ color: 'neutral', variant: 'solid' }"
            :next="{ color: 'neutral', variant: 'solid' }"
            :ui="{ viewport: 'rounded-xl bg-neutral-950', prev: 'start-2 sm:start-2', next: 'end-2 sm:end-2' }"
            @select="(indice: number) => (vista = indice)"
          >
            <div class="flex h-[70svh] items-center justify-center">
              <NuxtImg
                :src="foto.url"
                width="1600"
                sizes="sm:100vw md:100vw lg:976px"
                :loading="indice === inicio ? 'eager' : 'lazy'"
                :alt="foto.leyenda ?? `Foto de ${ciudad}`"
                class="max-h-full w-auto object-contain"
              />
            </div>
          </UCarousel>
          <figcaption v-if="actual" class="text-xs text-text-muted" aria-live="polite">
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
@media (prefers-reduced-motion: no-preference) {
  .galeria__foto {
    transition: transform 500ms cubic-bezier(0.2, 0.7, 0.2, 1);
  }
  button:hover .galeria__foto,
  button:focus-visible .galeria__foto {
    transform: scale(1.04);
  }
}
</style>
