<script setup lang="ts">
import { Map as MapaBase, Marker, setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { getBaseMapStyle } from "~/shared/utils/estiloMapa";
import type { Punto } from "../types/turismo";

/**
 * Dónde queda la ciudad en el mundo: un mapa quieto con un pin. Es decorativo (la ciudad
 * y el país ya están escritos al lado), por eso no recibe foco ni gestos.
 */
const props = withDefaults(defineProps<{ centro: Punto; zoom?: number }>(), { zoom: 3 });

const contenedor = ref<HTMLDivElement | null>(null);
const colorMode = useColorMode();
let mapa: MapaBase | null = null;

function crearPin() {
  const pin = document.createElement("span");
  pin.className = "mini-mapa__pin";
  return pin;
}

// Se crea cuando existe el contenedor y no en `onMounted`: al hidratar, Nuxt monta los
// componentes `.client` con un marcador y pinta la plantilla después (ver MapaAtracciones).
watch(contenedor, (elemento) => {
  if (elemento && !mapa) crearMapa(elemento);
}, { immediate: true, flush: "post" });

function crearMapa(elemento: HTMLDivElement) {
  setWorkerUrl(workerUrl);
  mapa = new MapaBase({
    container: elemento,
    style: getBaseMapStyle(colorMode.value),
    center: [props.centro.lon, props.centro.lat],
    zoom: props.zoom,
    interactive: false,
    attributionControl: { compact: true },
  });
  new Marker({ element: crearPin() }).setLngLat([props.centro.lon, props.centro.lat]).addTo(mapa);
  // MapLibre abre la atribución compacta hasta el primer arrastre, que en un mapa quieto no
  // llega nunca: se cierra al cargar y queda el botón «i» para verla.
  mapa.once("load", () => {
    elemento.querySelector(".maplibregl-compact-show")?.classList.remove("maplibregl-compact-show");
  });
}

watch(() => colorMode.value, (modo) => mapa?.setStyle(getBaseMapStyle(modo)));
watch(() => [props.centro.lat, props.centro.lon, props.zoom] as const, ([lat, lon, zoom]) => {
  mapa?.jumpTo({ center: [lon, lat], zoom });
});
onBeforeUnmount(() => {
  mapa?.remove();
  mapa = null;
});
</script>

<template>
  <div ref="contenedor" class="mini-mapa size-full" aria-hidden="true" />
</template>

<style scoped>
:deep(.mini-mapa__pin) {
  position: relative;
  display: block;
  width: 0.875rem;
  height: 0.875rem;
  border-radius: 9999px;
  background: var(--color-primary);
  box-shadow: 0 0 0 3px var(--color-surface-card);
}
/* Tres pulsos lentos al abrir indican «acá» y después se queda quieto. */
@media (prefers-reduced-motion: no-preference) {
  :deep(.mini-mapa__pin)::after {
    content: "";
    position: absolute;
    inset: -0.5rem;
    border-radius: inherit;
    border: 2px solid var(--color-primary);
    animation: mini-mapa-pulso 2.4s ease-out 3 both;
  }
}
@keyframes mini-mapa-pulso {
  from {
    opacity: 0.9;
    transform: scale(0.5);
  }
  to {
    opacity: 0;
    transform: scale(1.6);
  }
}
:deep(.maplibregl-ctrl-attrib) {
  font-size: 9px;
}
</style>
