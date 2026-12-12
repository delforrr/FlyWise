import type { Map } from 'maplibre-gl';
import type { MapboxOverlay } from '@deck.gl/mapbox';
import { useCamaraMapa } from './useCamaraMapa';

// Un único mapa por aplicación: los controles del HUD y la vista comparten su estado.
const mapInstance = shallowRef<Map | null>(null);
const overlayInstance = shallowRef<MapboxOverlay | null>(null);
const isLoaded = ref<boolean>(false);
/** El mapa no pudo crearse (p. ej. sin WebGL): la vista lo informa en lugar de esperar para siempre. */
const falloInicio = ref<boolean>(false);
const currentPitch = ref<number>(0);
const currentZoom = ref<number>(0);
const currentBearing = ref<number>(0);

/**
 * Estado del mapa compartido y movimientos de cámara, para los consumidores que se
 * renderizan también en el servidor (controles del HUD, atajos de teclado).
 * Solo importa tipos de MapLibre y Deck.gl: así esas librerías no entran al bundle del
 * servidor. Crear y destruir el mapa es de `useFlightMap`, que usa solo `FlightMap.client.vue`.
 */
export function useMapaCompartido() {
  const camara = useCamaraMapa(mapInstance, currentPitch, currentBearing);
  return {
    mapInstance,
    overlayInstance,
    isLoaded,
    falloInicio,
    currentPitch,
    pitch: currentPitch,
    currentZoom,
    zoom: currentZoom,
    currentBearing,
    bearing: currentBearing,
    ...camara,
  };
}
