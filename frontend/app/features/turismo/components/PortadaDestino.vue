<script setup lang="ts">
import { usePreviaDestino } from "../composables/usePreviaDestino";
import type { FichaDestino } from "../types/turismo";
import { nombrePais } from "../utils/paises";
import BanderaPais from "./BanderaPais.vue";

/**
 * Portada de la ficha: la foto de la ciudad a lo ancho, con el nombre, el país y los
 * aeropuertos encima, y un mini mapa de ubicación. Si se llegó desde una tarjeta, muestra
 * su miniatura y su nombre al instante (y la transición de vista los empalma) hasta que
 * carga la foto grande. Sin foto, el mapa ocupa el fondo.
 */
const props = defineProps<{ ficha: FichaDestino | null; iata: string }>();

const { de } = usePreviaDestino();
const previa = computed(() => de(props.iata));
const portada = computed(() => props.ficha?.portada ?? null);
const miniatura = computed(() => previa.value?.foto ?? null);
const foto = computed(() => portada.value ?? miniatura.value);
const nombre = computed(() => props.ficha?.ciudad.nombre ?? previa.value?.nombre ?? null);
const codigoPais = computed(() => props.ficha?.ciudad.codigoIsoPais ?? previa.value?.codigoIsoPais ?? null);
const pais = computed(() => nombrePais(codigoPais.value, props.ficha?.ciudad.pais ?? previa.value?.pais ?? ""));
/** El banner de Wikivoyage (7:1) recortado a media pantalla se vería borroso: va más bajo. */
const panoramica = computed(() => {
  const { ancho, alto } = foto.value ?? {};
  return Boolean(ancho && alto && ancho / alto > 2.5);
});
const sinFoto = computed(() => Boolean(props.ficha) && !foto.value);
const fotoCargada = ref(false);
watch(() => portada.value?.url, () => (fotoCargada.value = false));

const transicion = computed(() => ({
  foto: { viewTransitionName: `destino-foto-${props.iata}` },
  nombre: { viewTransitionName: `destino-nombre-${props.iata}` },
}));
const altura = computed(() => {
  if (panoramica.value) return "h-56 sm:h-72";
  if (sinFoto.value) return "h-72 sm:h-80";
  return "h-[62svh] min-h-[22rem] max-h-[40rem]";
});
</script>

<template>
  <header
    id="resumen"
    class="portada relative isolate -mx-3 scroll-mt-28 overflow-hidden sm:mx-0 sm:rounded-3xl"
    :class="[altura, sinFoto ? 'bg-surface-accent text-text-main' : 'bg-neutral-900 text-white']"
  >
    <div v-if="foto" class="portada__capa absolute inset-0 -z-20" :style="transicion.foto">
      <img
        v-if="miniatura"
        :src="miniatura.url"
        alt=""
        class="absolute inset-0 size-full object-cover"
        decoding="async"
      >
      <img
        v-if="portada"
        :src="portada.url"
        :width="portada.ancho ?? undefined"
        :height="portada.alto ?? undefined"
        alt=""
        class="portada__foto-final absolute inset-0 size-full object-cover"
        :class="{ 'is-cargada': fotoCargada || !miniatura }"
        loading="eager"
        fetchpriority="high"
        decoding="async"
        @load="fotoCargada = true"
      >
    </div>
    <ClientOnly v-else-if="sinFoto && ficha">
      <div class="absolute inset-0 -z-20 opacity-70">
        <MiniMapaUbicacion :centro="ficha.ciudad.centro" :zoom="5" />
      </div>
    </ClientOnly>
    <USkeleton v-else class="absolute inset-0 -z-20 rounded-none" />

    <span
      class="pointer-events-none absolute inset-0 -z-10"
      :class="sinFoto
        ? 'bg-linear-to-t from-background via-background/70 to-background/10'
        : 'bg-linear-to-t from-black/85 via-black/35 to-black/5'"
      aria-hidden="true"
    />

    <ClientOnly v-if="ficha && !sinFoto">
      <div class="absolute right-4 top-4 hidden h-32 w-44 overflow-hidden rounded-2xl shadow-lg ring-1 ring-white/25 sm:block">
        <MiniMapaUbicacion :centro="ficha.ciudad.centro" />
      </div>
    </ClientOnly>

    <div class="flex h-full flex-col justify-end gap-3 p-5 sm:p-8">
      <template v-if="nombre">
        <p class="flex items-center gap-2 text-sm sm:text-base" :class="sinFoto ? 'text-text-muted' : 'text-white/85'">
          <BanderaPais :codigo="codigoPais" />
          {{ pais }}
        </p>
        <h1
          class="w-fit max-w-full text-balance font-display text-4xl font-bold leading-[0.95] tracking-tight sm:text-6xl"
          :style="transicion.nombre"
        >
          {{ nombre }}
        </h1>
      </template>
      <div v-else role="status" class="space-y-3">
        <span class="sr-only">Cargando el destino {{ iata }}…</span>
        <USkeleton class="h-4 w-28" />
        <USkeleton class="h-12 w-72 max-w-full" />
      </div>
      <ul v-if="ficha" class="flex flex-wrap gap-1.5" aria-label="Aeropuertos de la ciudad">
        <li
          v-for="aeropuerto in ficha.ciudad.aeropuertos"
          :key="aeropuerto.iata"
          class="rounded-full px-3 py-1 text-xs backdrop-blur-sm"
          :class="sinFoto ? 'bg-surface-card/80 text-text-main ring-1 ring-border-subtle' : 'bg-white/12 text-white ring-1 ring-white/20'"
        >
          <span class="font-mono font-semibold">{{ aeropuerto.iata }}</span>
          <span class="ms-1.5 opacity-80">{{ aeropuerto.nombre }}</span>
        </li>
      </ul>
    </div>

    <p
      v-if="portada"
      class="absolute bottom-0 right-0 max-w-[60%] truncate rounded-tl-lg bg-black/45 px-2 py-0.5 text-3xs text-white/85"
    >
      Foto: <a :href="portada.pagina" target="_blank" rel="noopener noreferrer" class="underline">{{ portada.autor ?? "Wikimedia Commons" }}</a>
      <template v-if="portada.licencia">
        ·
        <a v-if="portada.licenciaUrl" :href="portada.licenciaUrl" target="_blank" rel="noopener noreferrer license" class="underline">{{ portada.licencia }}</a>
        <span v-else>{{ portada.licencia }}</span>
      </template>
    </p>
  </header>
</template>

<style scoped>
.portada__foto-final {
  opacity: 0;
  transition: opacity 500ms ease-out;
}
.portada__foto-final.is-cargada {
  opacity: 1;
}
/* Un acercamiento lento, una sola vez, al abrir la ficha. Va en la capa y no en cada foto
   para que la miniatura y la foto grande no se desfasen al fundirse. */
@media (prefers-reduced-motion: no-preference) {
  .portada__capa {
    animation: portada-acercamiento 14s cubic-bezier(0.2, 0.6, 0.2, 1) both;
  }
}
@media (prefers-reduced-motion: reduce) {
  .portada__foto-final {
    transition: none;
  }
}
@keyframes portada-acercamiento {
  from {
    transform: scale(1.08);
  }
  to {
    transform: scale(1);
  }
}
</style>
