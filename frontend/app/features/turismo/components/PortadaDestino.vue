<script setup lang="ts">
import type { ComponentPublicInstance } from "vue";
import { usePreviaDestino } from "../composables/usePreviaDestino";
import type { FichaDestino } from "../types/turismo";
import { grados, presentacionTiempo } from "../utils/clima";
import { nombrePais } from "../utils/paises";
import BanderaPais from "./BanderaPais.vue";
import UbicacionCiudad from "./UbicacionCiudad.vue";

/**
 * Portada de la ficha: la foto de la ciudad a lo ancho, con el nombre, el país y los
 * aeropuertos encima; la ubicación en el mapa se abre a pedido para no tapar la foto. Si se llegó desde una tarjeta, muestra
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
/** El tiempo de ahora, como adelanto del bloque de clima al que enlaza. */
const tiempo = computed(() => {
  const actual = props.ficha?.clima?.actual;
  if (!actual) return null;
  return { ...presentacionTiempo(actual.codigo, actual.esDeDia), temperatura: grados(actual.temperatura) };
});
const fotoCargada = ref(false);
const fotoFinal = useTemplateRef<ComponentPublicInstance>("fotoFinal");
watch(() => portada.value?.url, () => (fotoCargada.value = false));
// Si la foto llegó con el HTML del servidor, puede cargar antes de hidratar y su evento
// «load» ya pasó: se mira si está completa (NuxtImg expone el <img> en `$el`).
onMounted(() => {
  const img = fotoFinal.value?.$el as HTMLImageElement | undefined;
  if (img?.complete && img.naturalWidth > 0) fotoCargada.value = true;
});
/** El acercamiento arranca con una foto en pantalla (la miniatura o la grande ya cargada). */
const enMovimiento = computed(() => Boolean(miniatura.value) || fotoCargada.value);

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
    class="portada relative isolate -mx-3 overflow-hidden sm:mx-0 sm:rounded-3xl"
    :class="[altura, sinFoto ? 'bg-surface-accent text-text-main' : 'bg-neutral-900 text-white']"
  >
    <div
      v-if="foto"
      class="portada__capa absolute inset-0 -z-20"
      :class="{ 'is-animada': enMovimiento }"
      :style="transicion.foto"
    >
      <NuxtImg
        v-if="miniatura"
        :src="miniatura.url"
        width="480"
        sizes="sm:100vw md:640px"
        alt=""
        class="absolute inset-0 size-full object-cover"
        decoding="async"
      />
      <NuxtImg
        v-if="portada"
        ref="fotoFinal"
        :src="portada.url"
        width="1600"
        sizes="sm:100vw md:100vw lg:100vw xl:1104px"
        alt=""
        class="portada__foto-final absolute inset-0 size-full object-cover"
        :class="{ 'is-cargada': fotoCargada || !miniatura }"
        loading="eager"
        fetchpriority="high"
        decoding="async"
        @load="fotoCargada = true"
      />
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

    <div class="flex h-full flex-col justify-end gap-3 p-5 sm:p-8">
      <template v-if="nombre">
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm sm:text-base" :class="sinFoto ? 'text-text-muted' : 'text-white/85'">
          <p class="flex items-center gap-2">
            <BanderaPais :codigo="codigoPais" />
            {{ pais }}
          </p>
          <UbicacionCiudad v-if="ficha && !sinFoto" :centro="ficha.ciudad.centro" :ciudad="ficha.ciudad.nombre" :pais="pais" />
          <a
            v-if="tiempo"
            href="#clima"
            class="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs tabular-nums ring-1 ring-current/30 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
            :class="sinFoto ? 'hover:bg-surface-accent focus-visible:outline-primary' : 'hover:bg-white/15 focus-visible:outline-white'"
          >
            <UIcon :name="tiempo.icono" class="size-4" aria-hidden="true" />
            <span><span class="sr-only">Ahora: </span>{{ tiempo.temperatura }} · {{ tiempo.texto }}</span>
          </a>
        </div>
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
/* «Ken Burns»: al abrir la ficha la foto arranca ampliada al 115 % y se aleja despacio hasta
   su tamaño, una sola vez. Va en la capa y no en cada foto para que la miniatura y la foto
   grande no se desfasen al fundirse; arranca cuando hay una foto visible. */
@media (prefers-reduced-motion: no-preference) {
  .portada__capa {
    transform: scale(1.15);
  }
  .portada__capa.is-animada {
    animation: portada-acercamiento 18s cubic-bezier(0.25, 0.5, 0.25, 1) both;
  }
}
@media (prefers-reduced-motion: reduce) {
  .portada__foto-final {
    transition: none;
  }
}
@keyframes portada-acercamiento {
  from {
    transform: scale(1.15);
  }
  to {
    transform: scale(1);
  }
}
</style>
