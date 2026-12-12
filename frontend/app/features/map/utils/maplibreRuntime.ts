import { Map, setWorkerUrl, type MapOptions } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { CAMARA_INICIAL } from "./camaraMapa";
import { getBaseMapStyle } from "~/shared/utils/estiloMapa";

const ATRIBUCION_DATOS = [
  'Rutas: <a href="https://openflights.org/data" target="_blank" rel="noopener">OpenFlights</a> (ODbL)',
  'Aeropuertos: <a href="https://ourairports.com/data/" target="_blank" rel="noopener">OurAirports</a>',
  "Puntualidad: BTS, OAG, ANAC Brasil",
];

export interface MapRenderProfile {
  allow3D: boolean;
  dpr: number;
}

/** Nuxt publica el worker y sus dependencias con una URL generada por Vite. */
export function createBaseMap(
  container: HTMLElement | string,
  colorMode: string,
  profile: MapRenderProfile,
  camera: Partial<Pick<MapOptions, "center" | "zoom" | "pitch" | "bearing">> = {},
): Map {
  setWorkerUrl(workerUrl);
  const map = new Map({
    container,
    style: getBaseMapStyle(colorMode),
    ...CAMARA_INICIAL,
    ...camera,
    pitch: profile.allow3D ? (camera.pitch ?? CAMARA_INICIAL.pitch) : 0,
    maxPitch: profile.allow3D ? 60 : 0,
    dragRotate: profile.allow3D,
    touchPitch: profile.allow3D,
    pixelRatio: profile.dpr,
    minZoom: 1.5,
    maxZoom: 7.5, // Máximo zoom aeronáutico: evita renderizar calles y edificios
    // ODbL exige atribuir los datos de rutas; el mapa base trae la suya (CARTO, OpenStreetMap).
    attributionControl: { compact: true, customAttribution: ATRIBUCION_DATOS },
    renderWorldCopies: false,
  });
  if (!profile.allow3D) {
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
  }
  return map;
}

export function applyMapRenderProfile(map: Map, profile: MapRenderProfile): void {
  map.setPixelRatio(profile.dpr);
  map.setMaxPitch(profile.allow3D ? 60 : 0);
  if (profile.allow3D) {
    map.dragRotate.enable();
    map.touchPitch.enable();
    map.touchZoomRotate.enableRotation();
    map.keyboard.enableRotation();
  } else {
    map.setPitch(0);
    map.dragRotate.disable();
    map.touchPitch.disable();
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
  }
}
