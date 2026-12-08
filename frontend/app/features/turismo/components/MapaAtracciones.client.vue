<script setup lang="ts">
import { LngLatBounds, Map as MapaBase, Popup, setWorkerUrl, type GeoJSONSource } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { getBaseMapStyle } from "~/shared/utils/estiloMapa";
import type { AeropuertoDeCiudad, Punto } from "../types/turismo";
import type { PuntoAtraccion } from "../utils/presentacionTurismo";

/**
 * Mapa de atracciones de la guía (MapLibre). Es un complemento: cada punto también figura
 * en su sección como texto, así que no hace falta el mapa para acceder al contenido.
 */
const props = defineProps<{ puntos: PuntoAtraccion[]; centro: Punto; aeropuertos: AeropuertoDeCiudad[] }>();

const contenedor = ref<HTMLDivElement | null>(null);
const colorMode = useColorMode();
let mapa: MapaBase | null = null;

const datos = () => ({
  type: "FeatureCollection" as const,
  features: props.puntos.map((punto) => ({
    type: "Feature" as const,
    geometry: { type: "Point" as const, coordinates: [punto.lon, punto.lat] },
    properties: { nombre: punto.nombre, seccion: punto.seccion },
  })),
});

function encuadrar() {
  if (!mapa || !props.puntos.length) return;
  const limites = new LngLatBounds();
  for (const { lon, lat } of props.puntos) limites.extend([lon, lat]);
  mapa.fitBounds(limites, { padding: 40, maxZoom: 14, duration: 0 });
}

/** Idempotente: «style.load» llega antes que «load» y ambos la invocan. */
function agregarCapas() {
  if (!mapa || mapa.getSource("atracciones")) return;
  mapa.addSource("atracciones", { type: "geojson", data: datos() });
  mapa.addLayer({
    id: "atracciones",
    type: "circle",
    source: "atracciones",
    paint: { "circle-radius": 6, "circle-color": "#38bdf8", "circle-stroke-width": 2, "circle-stroke-color": "#0b1220" },
  });
}

onMounted(() => {
  if (!contenedor.value) return;
  setWorkerUrl(workerUrl);
  mapa = new MapaBase({
    container: contenedor.value,
    style: getBaseMapStyle(colorMode.value),
    center: [props.centro.lon, props.centro.lat],
    zoom: 11,
    attributionControl: { compact: true },
    cooperativeGestures: true,
  });
  mapa.on("load", () => {
    agregarCapas();
    encuadrar();
  });
  // Cambiar el estilo borra las capas propias: se vuelven a agregar.
  mapa.on("style.load", () => {
    agregarCapas();
  });
  mapa.on("click", "atracciones", (evento) => {
    const [rasgo] = evento.features ?? [];
    if (!mapa || !rasgo || rasgo.geometry.type !== "Point") return;
    const contenido = document.createElement("div");
    const titulo = document.createElement("strong");
    titulo.textContent = String(rasgo.properties.nombre);
    const seccion = document.createElement("p");
    seccion.textContent = String(rasgo.properties.seccion);
    contenido.append(titulo, seccion);
    new Popup({ closeButton: true }).setLngLat(rasgo.geometry.coordinates as [number, number]).setDOMContent(contenido).addTo(mapa);
  });
  mapa.on("mouseenter", "atracciones", () => { if (mapa) mapa.getCanvas().style.cursor = "pointer"; });
  mapa.on("mouseleave", "atracciones", () => { if (mapa) mapa.getCanvas().style.cursor = ""; });
});

watch(() => props.puntos, () => {
  (mapa?.getSource("atracciones") as GeoJSONSource | undefined)?.setData(datos());
  encuadrar();
});
watch(() => colorMode.value, (modo) => mapa?.setStyle(getBaseMapStyle(modo)));
onBeforeUnmount(() => {
  mapa?.remove();
  mapa = null;
});

defineExpose({ encuadrar });
</script>

<template>
  <div
    ref="contenedor"
    role="region"
    :aria-label="`Mapa con ${puntos.length} atracciones de la guía; también están listadas en cada sección`"
    class="h-72 w-full overflow-hidden rounded-xl border border-border-subtle sm:h-96"
  />
  <p class="mt-2 text-2xs text-text-muted">
    Aeropuertos de la ciudad: {{ aeropuertos.map((a) => a.iata).join(", ") }}. Tocá un punto para ver su nombre.
  </p>
</template>
