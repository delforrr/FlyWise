<script setup lang="ts">
import { formatearCantidad } from "~/shared/utils/formato";
import { useContador } from "../composables/useContador";
import { usePreviaDestino } from "../composables/usePreviaDestino";
import type { CiudadIndice } from "../types/turismo";
import { nombrePais } from "../utils/paises";
import BanderaPais from "./BanderaPais.vue";

/**
 * Ciudad del índice; enlaza a su ficha. Con foto, el texto va en blanco sobre un velo;
 * sin foto, sobre la superficie del tema con el IATA de marca de agua.
 */
const props = withDefaults(defineProps<{ ciudad: CiudadIndice; grande?: boolean; prioritaria?: boolean }>(), {
  grande: false,
  prioritaria: false,
});
const nombre = computed(() => props.ciudad.nombreEs ?? props.ciudad.ciudad);
const pais = computed(() => nombrePais(props.ciudad.codigoIsoPais, props.ciudad.pais));
// Un componente expone su elemento raíz en `$el`.
const insigniaRutas = useTemplateRef<{ $el: HTMLElement }>("insigniaRutas");
const numeroRutas = computed(() => insigniaRutas.value?.$el ?? null);
const rutas = useContador(() => props.ciudad.cantidadRutas, numeroRutas);
const fotoFallida = ref(false);
/** Una foto que no carga se trata como ausente: el texto blanco no se leería sobre el fondo. */
const conFoto = computed(() => Boolean(props.ciudad.foto) && !fotoFallida.value);
const fotoCargada = ref(false);
const { recordar } = usePreviaDestino();
/** Nombres compartidos con la portada de la ficha: la foto y el título «vuelan» al navegar. */
const transicion = computed(() => ({
  foto: { viewTransitionName: `destino-foto-${props.ciudad.iata}` },
  nombre: { viewTransitionName: `destino-nombre-${props.ciudad.iata}` },
}));
</script>

<template>
  <NuxtLink
    :to="`/destinos/${ciudad.iata}`"
    class="tarjeta-ciudad group relative isolate flex h-full min-h-44 flex-col justify-end overflow-hidden rounded-2xl border border-border-subtle p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    :class="[conFoto ? 'bg-neutral-800 text-white' : 'bg-surface-accent text-text-main', grande ? 'sm:p-6' : '']"
    @click="recordar(ciudad)"
  >
    <template v-if="ciudad.foto && conFoto">
      <NuxtImg
        :src="ciudad.foto.url"
        :width="ciudad.foto.ancho ?? undefined"
        :height="ciudad.foto.alto ?? undefined"
        :sizes="grande ? 'sm:100vw lg:50vw' : 'sm:100vw md:50vw lg:25vw'"
        alt=""
        :loading="prioritaria ? 'eager' : 'lazy'"
        :fetchpriority="prioritaria ? 'high' : 'auto'"
        decoding="async"
        class="tarjeta-ciudad__foto absolute inset-0 -z-20 size-full object-cover"
        :class="{ 'is-cargada': fotoCargada }"
        :style="transicion.foto"
        @load="fotoCargada = true"
        @error="fotoFallida = true"
      />
      <span class="absolute inset-0 -z-10 bg-linear-to-t from-black/80 via-black/25 to-black/10" aria-hidden="true" />
    </template>
    <span
      v-else
      class="pointer-events-none absolute -right-2 -top-4 -z-10 select-none font-mono font-bold leading-none text-text-main/6"
      :class="grande ? 'text-[9rem]' : 'text-7xl'"
      aria-hidden="true"
    >{{ ciudad.iata }}</span>

    <UBadge
      ref="insigniaRutas"
      color="neutral"
      variant="subtle"
      size="md"
      icon="i-lucide-plane"
      class="absolute right-3 top-3 rounded-full tabular-nums backdrop-blur-sm"
      :class="conFoto ? 'bg-black/45 text-white' : 'bg-surface-card/80 text-text-muted'"
    >
      {{ formatearCantidad(rutas) }} <span class="sr-only">rutas</span>
    </UBadge>

    <span class="flex items-center gap-1.5 text-sm" :class="conFoto ? 'text-white/85' : 'text-text-muted'">
      <BanderaPais :codigo="ciudad.codigoIsoPais" />
      {{ pais }}
    </span>
    <span
      class="w-fit font-display font-bold leading-tight tracking-tight"
      :class="grande ? 'text-3xl sm:text-5xl' : 'text-xl'"
      :style="transicion.nombre"
    >{{ nombre }}</span>
    <span class="mt-1 font-mono text-xs" :class="conFoto ? 'text-white/75' : 'text-text-muted'">
      {{ ciudad.aeropuertos.map((a) => a.iata).join(" ") }}
    </span>
  </NuxtLink>
</template>

<style scoped>
.tarjeta-ciudad__foto {
  opacity: 0;
  transition: opacity 400ms ease-out, transform 700ms cubic-bezier(0.2, 0.7, 0.2, 1);
}
.tarjeta-ciudad__foto.is-cargada {
  opacity: 1;
}
@media (prefers-reduced-motion: no-preference) {
  .tarjeta-ciudad:hover .tarjeta-ciudad__foto,
  .tarjeta-ciudad:focus-visible .tarjeta-ciudad__foto {
    transform: scale(1.04);
  }
}
@media (prefers-reduced-motion: reduce) {
  .tarjeta-ciudad__foto {
    transition: none;
  }
}
</style>
