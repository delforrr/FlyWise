<script setup lang="ts">
import { LngLatBounds, Map as MapaBase, Popup, setWorkerUrl, type GeoJSONSource } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { getBaseMapStyle } from "~/shared/utils/estiloMapa";
import type { AeropuertoDeCiudad, Punto } from "../types/turismo";
import { limitesNavegacion, ZOOM_ATRACCIONES, type PuntoAtraccion } from "../utils/presentacionTurismo";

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
    properties: { nombre: punto.nombre, seccion: punto.seccion, descripcion: punto.descripcion ?? "" },
  })),
});

function encuadrar() {
  if (!mapa || !props.puntos.length) return;
  const limites = new LngLatBounds();
  for (const { lon, lat } of props.puntos) limites.extend([lon, lat]);
  mapa.fitBounds(limites, { padding: 40, maxZoom: 14, duration: 0 });
}

/** Lo que se puede recorrer: las atracciones, los aeropuertos y el centro de la ciudad. */
const limitesRecorrido = () => limitesNavegacion([props.centro, ...props.puntos, ...props.aeropuertos.map((a) => ({ lat: a.latitud, lon: a.longitud }))]);

/** Contenido del popup con textContent: los textos vienen de Wikivoyage y no se interpretan como HTML. */
function contenidoPopup(propiedades: Record<string, unknown>) {
  const contenido = document.createElement("div");
  const seccion = document.createElement("p");
  seccion.className = "popup-atraccion__seccion";
  seccion.textContent = String(propiedades.seccion ?? "");
  const titulo = document.createElement("strong");
  titulo.className = "popup-atraccion__titulo";
  titulo.textContent = String(propiedades.nombre ?? "");
  contenido.append(seccion, titulo);
  const descripcion = String(propiedades.descripcion ?? "");
  if (descripcion) {
    const texto = document.createElement("p");
    texto.className = "popup-atraccion__descripcion";
    texto.textContent = descripcion;
    contenido.append(texto);
  }
  return contenido;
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
    minZoom: ZOOM_ATRACCIONES.minimo,
    maxZoom: ZOOM_ATRACCIONES.maximo,
    maxBounds: limitesRecorrido() ?? undefined,
    locale: { "Popup.Close": "Cerrar" },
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
    new Popup({ closeButton: true, className: "popup-atraccion", maxWidth: "16rem" })
      .setLngLat(rasgo.geometry.coordinates as [number, number])
      .setDOMContent(contenidoPopup(rasgo.properties))
      .addTo(mapa);
  });
  mapa.on("mouseenter", "atracciones", () => { if (mapa) mapa.getCanvas().style.cursor = "pointer"; });
  mapa.on("mouseleave", "atracciones", () => { if (mapa) mapa.getCanvas().style.cursor = ""; });
});

watch(() => props.puntos, () => {
  (mapa?.getSource("atracciones") as GeoJSONSource | undefined)?.setData(datos());
  mapa?.setMaxBounds(limitesRecorrido());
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

<style scoped>
/* El popup de MapLibre trae fondo blanco fijo y hereda el color de texto de la página:
   en modo oscuro el texto quedaba blanco sobre blanco. Se pinta con los tokens del tema. */
:deep(.popup-atraccion .maplibregl-popup-content) {
  background: var(--color-surface-elevated);
  color: var(--color-text-main);
  border: 1px solid var(--color-border-subtle);
  border-radius: 0.75rem;
  padding: 0.625rem 2rem 0.625rem 0.75rem;
  box-shadow: var(--bezel-inner-shadow);
  font-size: 0.8125rem;
  line-height: 1.4;
}
:deep(.popup-atraccion .maplibregl-popup-close-button) {
  color: var(--color-text-muted);
  font-size: 1.125rem;
  width: 1.75rem;
  height: 1.75rem;
}
:deep(.popup-atraccion .maplibregl-popup-close-button:hover) {
  color: var(--color-text-main);
  background: transparent;
}
:deep(.popup-atraccion.maplibregl-popup-anchor-bottom .maplibregl-popup-tip),
:deep(.popup-atraccion.maplibregl-popup-anchor-bottom-left .maplibregl-popup-tip),
:deep(.popup-atraccion.maplibregl-popup-anchor-bottom-right .maplibregl-popup-tip) {
  border-top-color: var(--color-surface-elevated);
}
:deep(.popup-atraccion.maplibregl-popup-anchor-top .maplibregl-popup-tip),
:deep(.popup-atraccion.maplibregl-popup-anchor-top-left .maplibregl-popup-tip),
:deep(.popup-atraccion.maplibregl-popup-anchor-top-right .maplibregl-popup-tip) {
  border-bottom-color: var(--color-surface-elevated);
}
:deep(.popup-atraccion.maplibregl-popup-anchor-left .maplibregl-popup-tip) {
  border-right-color: var(--color-surface-elevated);
}
:deep(.popup-atraccion.maplibregl-popup-anchor-right .maplibregl-popup-tip) {
  border-left-color: var(--color-surface-elevated);
}
:deep(.popup-atraccion__seccion) {
  color: var(--color-primary);
  font-size: 0.6875rem;
  font-weight: 600;
}
:deep(.popup-atraccion__titulo) {
  display: block;
  font-weight: 600;
}
:deep(.popup-atraccion__descripcion) {
  margin-top: 0.25rem;
  color: var(--color-text-muted);
  font-size: 0.75rem;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
