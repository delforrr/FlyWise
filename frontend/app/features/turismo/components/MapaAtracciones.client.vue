<script setup lang="ts">
import { usePreferredReducedMotion } from "@vueuse/core";
import { LngLatBounds, Map as MapaBase, Marker, Popup, setWorkerUrl, type ExpressionSpecification, type GeoJSONSource } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { getBaseMapStyle } from "~/shared/utils/estiloMapa";
import type { AeropuertoDeCiudad, ClaveSeccion, Punto } from "../types/turismo";
import LeyendaMapa from "./LeyendaMapa.vue";
import { useAtraccionElegida } from "../composables/useAtraccionElegida";
import { COLOR_SECCION, limitesNavegacion, seccionesDelMapa, ZOOM_ATRACCIONES, type PuntoAtraccion } from "../utils/presentacionTurismo";

/**
 * Mapa de atracciones de la guía (MapLibre). Es un complemento: cada punto también figura
 * en su sección como texto, así que no hace falta el mapa para acceder al contenido.
 */
const props = defineProps<{ puntos: PuntoAtraccion[]; centro: Punto; aeropuertos: AeropuertoDeCiudad[] }>();

const contenedor = ref<HTMLDivElement | null>(null);
const colorMode = useColorMode();
const movimientoReducido = usePreferredReducedMotion();
let mapa: MapaBase | null = null;
const ocultas = ref<ClaveSeccion[]>([]);
const oscuro = computed(() => colorMode.value !== "light");
const secciones = computed(() =>
  seccionesDelMapa(props.puntos).map(({ colores, ...seccion }) => ({ ...seccion, color: oscuro.value ? colores.oscuro : colores.claro })));

/** Color por sección con una expresión `match`: un solo layer para todos los puntos. */
function colorPorSeccion(): ExpressionSpecification {
  const pares = (Object.keys(COLOR_SECCION) as ClaveSeccion[]).flatMap((clave) => [clave, COLOR_SECCION[clave][oscuro.value ? "oscuro" : "claro"]]);
  return ["match", ["get", "clave"], ...pares, "#94a3b8"] as unknown as ExpressionSpecification;
}
const filtro = (): ExpressionSpecification => ["!", ["in", ["get", "clave"], ["literal", ocultas.value]]];

const datos = () => ({
  type: "FeatureCollection" as const,
  features: props.puntos.map((punto) => ({
    type: "Feature" as const,
    geometry: { type: "Point" as const, coordinates: [punto.lon, punto.lat] },
    properties: {
      nombre: punto.nombre,
      clave: punto.clave,
      seccion: punto.seccion,
      descripcion: punto.descripcion ?? "",
      imagen: punto.imagen ?? "",
    },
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
  const imagen = String(propiedades.imagen ?? "");
  if (imagen.startsWith("https://")) {
    const foto = document.createElement("img");
    foto.className = "popup-atraccion__foto";
    foto.src = imagen;
    foto.alt = "";
    contenido.append(foto);
  }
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

let popup: Popup | null = null;
function abrirPopup(lugar: [number, number], propiedades: Record<string, unknown>) {
  if (!mapa) return;
  popup?.remove();
  popup = new Popup({ closeButton: true, className: "popup-atraccion", maxWidth: "16rem" })
    .setLngLat(lugar)
    .setDOMContent(contenidoPopup(propiedades))
    .addTo(mapa);
}

/** «Ver en el mapa» desde un listado: vuela al punto y abre su ficha. */
const { elegida } = useAtraccionElegida();
function mostrarElegida() {
  const destino = elegida.value;
  const punto = destino && props.puntos.find((p) => p.nombre === destino.nombre && p.lat === destino.lat && p.lon === destino.lon);
  if (!mapa || !destino || !punto) return;
  ocultas.value = ocultas.value.filter((clave) => clave !== punto.clave);
  // El punto queda algo más abajo del centro para que su ficha entre arriba.
  mapa.flyTo({ center: [punto.lon, punto.lat], offset: [0, 70], zoom: Math.max(mapa.getZoom(), 15), duration: movimientoReducido.value === "reduce" ? 0 : 1200 });
  abrirPopup([punto.lon, punto.lat], { ...punto, descripcion: punto.descripcion ?? "", imagen: punto.imagen ?? "" });
}

/** Idempotente: «style.load» llega antes que «load» y ambos la invocan. */
function agregarCapas() {
  if (!mapa || mapa.getSource("atracciones")) return;
  mapa.addSource("atracciones", { type: "geojson", data: datos() });
  mapa.addLayer({
    id: "atracciones",
    type: "circle",
    source: "atracciones",
    filter: filtro(),
    paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 5, 15, 8],
      "circle-color": colorPorSeccion(),
      // Anillo del color de la superficie: separa puntos superpuestos y da contraste.
      "circle-stroke-width": 2,
      "circle-stroke-color": oscuro.value ? "#0b1220" : "#ffffff",
    },
  });
}

/** Aeropuertos como marcadores aparte: no son atracciones y no se filtran con ellas. */
const AVION = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/></svg>';
let marcadores: Marker[] = [];

/** Vuela al aeropuerto (que suele quedar fuera del encuadre de las atracciones) y abre su ficha. */
function verAeropuerto(iata: string) {
  const indice = props.aeropuertos.findIndex((a) => a.iata === iata);
  const aeropuerto = props.aeropuertos[indice];
  const marcador = marcadores[indice];
  if (!mapa || !aeropuerto || !marcador) return;
  mapa.flyTo({ center: [aeropuerto.longitud, aeropuerto.latitud], zoom: Math.max(mapa.getZoom(), 12), duration: movimientoReducido.value === "reduce" ? 0 : 1200 });
  // La ficha se abre al terminar el vuelo: abierta antes, queda fuera del mapa y al recibir
  // el foco el navegador desplaza la página para mostrarla.
  mapa.once("moveend", () => {
    if (!marcador.getPopup()?.isOpen()) marcador.togglePopup();
  });
}
function agregarAeropuertos() {
  if (!mapa) return;
  for (const marcador of marcadores) marcador.remove();
  marcadores = props.aeropuertos.map((aeropuerto) => {
    const pin = document.createElement("span");
    pin.className = "aeropuerto-pin";
    pin.innerHTML = AVION;
    const codigo = document.createElement("span");
    codigo.textContent = aeropuerto.iata;
    pin.append(codigo);
    const ficha = document.createElement("strong");
    ficha.textContent = aeropuerto.nombre;
    return new Marker({ element: pin })
      .setLngLat([aeropuerto.longitud, aeropuerto.latitud])
      .setPopup(new Popup({ className: "popup-atraccion", offset: 14 }).setDOMContent(ficha))
      .addTo(mapa as MapaBase);
  });
}

/**
 * El mapa se crea cuando existe su contenedor, no en `onMounted`: al hidratar una página
 * que vino del servidor, Nuxt monta los componentes `.client` con un marcador y recién
 * después pinta su plantilla, así que en `onMounted` el contenedor todavía es null.
 */
watch(contenedor, (elemento) => {
  if (elemento && !mapa) crearMapa(elemento);
}, { immediate: true, flush: "post" });

function crearMapa(elemento: HTMLDivElement) {
  setWorkerUrl(workerUrl);
  mapa = new MapaBase({
    container: elemento,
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
    agregarAeropuertos();
    encuadrar();
    // Si se pidió un punto antes de que el mapa existiera (estaba fuera de pantalla).
    mostrarElegida();
  });
  // Cambiar el estilo borra las capas propias: se vuelven a agregar.
  mapa.on("style.load", () => {
    agregarCapas();
  });
  mapa.on("click", "atracciones", (evento) => {
    const [rasgo] = evento.features ?? [];
    if (!rasgo || rasgo.geometry.type !== "Point") return;
    abrirPopup(rasgo.geometry.coordinates as [number, number], rasgo.properties);
  });
  mapa.on("mouseenter", "atracciones", () => { if (mapa) mapa.getCanvas().style.cursor = "pointer"; });
  mapa.on("mouseleave", "atracciones", () => { if (mapa) mapa.getCanvas().style.cursor = ""; });
}

watch(() => props.puntos, () => {
  (mapa?.getSource("atracciones") as GeoJSONSource | undefined)?.setData(datos());
  mapa?.setMaxBounds(limitesRecorrido());
  encuadrar();
});
watch(() => colorMode.value, (modo) => mapa?.setStyle(getBaseMapStyle(modo)));
watch(ocultas, () => mapa?.getLayer("atracciones") && mapa.setFilter("atracciones", filtro()));
watch(() => props.aeropuertos, agregarAeropuertos);
watch(() => elegida.value?.vez, () => mapa?.loaded() && mostrarElegida());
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
  <LeyendaMapa
    v-model:ocultas="ocultas"
    class="mt-2.5"
    :secciones="secciones"
    :aeropuertos="aeropuertos.map((a) => a.iata)"
    @ver-aeropuerto="verAeropuerto"
  />
</template>

<style scoped>
:deep(.aeropuerto-pin) {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.125rem 0.5rem 0.125rem 0.375rem;
  border-radius: 9999px;
  background: var(--color-surface-elevated);
  color: var(--color-text-main);
  border: 1px solid var(--color-border-subtle);
  box-shadow: 0 1px 4px rgb(0 0 0 / 0.25);
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: 0.6875rem;
  font-weight: 600;
  cursor: pointer;
}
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
:deep(.popup-atraccion__foto) {
  display: block;
  width: 100%;
  height: 6rem;
  margin-bottom: 0.5rem;
  border-radius: 0.5rem;
  object-fit: cover;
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
