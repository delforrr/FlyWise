import { watch } from 'vue';
import type { IControl, Map } from 'maplibre-gl';
import * as maplibregl from 'maplibre-gl';
import mapWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { MapboxOverlay } from '@deck.gl/mapbox';
import { useCatalog } from '~/features/rutas/composables/useCatalog';
import { useCountryLocale } from '~/shared/composables/useCountryLocale';
import { CAMARA_INICIAL } from '../utils/camaraMapa';
import { crearLocalizadorEtiquetas } from '../utils/localizadorEtiquetas';
import { buildFlightMapLayers } from '../utils/mapLayers';
import { MAP_STYLES } from '../utils/mapUtils';
import { cambioPorClic, objetoDelMapa } from '../utils/seleccionDesdeMapa';
import { useCamaraMapa } from './useCamaraMapa';
import { useGlobalMap } from './useGlobalMap';

// Un único mapa por aplicación: los controles del HUD y la vista comparten su estado.
const mapInstance = shallowRef<Map | null>(null);
const overlayInstance = shallowRef<MapboxOverlay | null>(null);
const isLoaded = ref<boolean>(false);
const currentPitch = ref<number>(0);
const currentZoom = ref<number>(0);
const currentBearing = ref<number>(0);
let stopLanguageWatch: (() => void) | null = null;
let resilienceTimer: ReturnType<typeof setTimeout> | null = null;

/** Si el mapa no avisa que cargó en este tiempo, se lo da por listo para no bloquear la vista. */
const ESPERA_CARGA_MS = 800;

export const useFlightMap = () => {
  const { aeropuertos } = useCatalog();
  const {
    setHoveredEntity, clearHoveredEntity, setRoute, setOrigin, setDestination, selectedOrigin, selectedDestination, matchingRoutes,
  } = useFlightSelection();
  const colorMode = useColorMode();
  const globalMap = useGlobalMap();
  const { locale } = useCountryLocale();
  const camara = useCamaraMapa(mapInstance, currentPitch, currentBearing);

  /** Con una selección se dibujan sus rutas; sin selección, las de la vista global. */
  function buildLayers() {
    return buildFlightMapLayers({
      isLight: colorMode.value === 'light',
      selectedOrigin: selectedOrigin.value,
      selectedDestination: selectedDestination.value,
      matchingRoutes: selectedOrigin.value || selectedDestination.value ? matchingRoutes.value : globalMap.visibleRoutes.value,
      aeropuertos: aeropuertos.value,
    });
  }

  function updateLayers(): void {
    overlayInstance.value?.setProps({ layers: buildLayers() });
  }

  function setBaseMapStyle(styleUrl: string): void {
    mapInstance.value?.setStyle(styleUrl);
  }

  function crearOverlay() {
    return new MapboxOverlay({
      interleaved: false,
      pickingRadius: 10,
      layers: buildLayers(),
      getCursor: ({ isHovering }) => (isHovering ? 'pointer' : 'default'),
      onHover: (info) => {
        const objeto = objetoDelMapa(info?.object);
        if (!objeto) return clearHoveredEntity();
        setHoveredEntity({ ...objeto, x: Math.round(info.x), y: Math.round(info.y) });
      },
      onClick: (info) => {
        const objeto = objetoDelMapa(info?.object);
        const cambio = objeto && cambioPorClic(objeto, selectedOrigin.value, selectedDestination.value);
        if (!cambio) return;
        if (cambio.accion === 'ruta') setRoute(cambio.origenId, cambio.destinoId);
        else if (cambio.accion === 'destino') setDestination(cambio.id);
        else if (cambio.id) setOrigin(cambio.id);
        else setOrigin();
      },
    });
  }

  /** Crea MapLibre en el contenedor y le acopla Deck.gl. Solo en el cliente. */
  function initMap(container: HTMLElement | string, options?: Partial<typeof CAMARA_INICIAL>): void {
    if (!container || mapInstance.value) return;
    try {
      // Nuxt publica el worker y sus dependencias con una URL generada por Vite.
      maplibregl.setWorkerUrl(mapWorkerUrl);
      const map = new maplibregl.Map({
        container,
        style: colorMode.value === 'light' ? MAP_STYLES.light : MAP_STYLES.dark,
        ...CAMARA_INICIAL,
        ...options,
        minZoom: 1.5,
        maxZoom: 7.5, // Máximo zoom aeronáutico: evita renderizar calles y edificios
        attributionControl: { compact: true },
        renderWorldCopies: false,
      });
      mapInstance.value = map;
      stopLanguageWatch = watch(locale, crearLocalizadorEtiquetas(map, () => locale.value));

      const deckOverlay = crearOverlay();
      overlayInstance.value = deckOverlay;
      // MapboxOverlay implementa la interfaz de control de Mapbox, compatible con MapLibre en tiempo de ejecución.
      map.addControl(deckOverlay as unknown as IControl);

      const handleReady = () => {
        if (resilienceTimer) {
          clearTimeout(resilienceTimer);
          resilienceTimer = null;
        }
        isLoaded.value = true;
        currentPitch.value = map.getPitch();
        currentZoom.value = map.getZoom();
        currentBearing.value = map.getBearing();
        map.resize();
        updateLayers();
      };
      if (map.loaded()) handleReady();
      else map.once('load', handleReady);
      resilienceTimer = setTimeout(() => {
        if (isLoaded.value || !mapInstance.value) return;
        console.info(`[FlyWise useFlightMap] Fallback de seguridad (${ESPERA_CARGA_MS}ms) activado: forzando isLoaded.`);
        handleReady();
      }, ESPERA_CARGA_MS);

      map.on('error', (e) => console.warn('[MapLibre Warning]', e));
      map.on('pitch', () => { currentPitch.value = map.getPitch(); });
      map.on('zoom', () => { currentZoom.value = map.getZoom(); });
      map.on('rotate', () => { currentBearing.value = map.getBearing(); });
    } catch (err) {
      console.error('[FlyWise useFlightMap] Error al inicializar MapLibre / Deck.gl:', err);
    }
  }

  function destroyMap(): void {
    stopLanguageWatch?.();
    stopLanguageWatch = null;
    if (resilienceTimer) {
      clearTimeout(resilienceTimer);
      resilienceTimer = null;
    }
    const overlay = overlayInstance.value;
    if (overlay) {
      // Sin mapa, o si MapLibre ya lo soltó, el overlay se libera por su cuenta.
      try {
        if (mapInstance.value) mapInstance.value.removeControl(overlay as unknown as IControl);
        else overlay.finalize();
      } catch {
        overlay.finalize();
      }
      overlayInstance.value = null;
    }
    mapInstance.value?.remove();
    mapInstance.value = null;
    isLoaded.value = false;
    currentPitch.value = 0;
    currentZoom.value = 0;
    currentBearing.value = 0;
  }

  return {
    mapInstance,
    overlayInstance,
    isLoaded,
    currentPitch,
    pitch: currentPitch,
    currentZoom,
    zoom: currentZoom,
    currentBearing,
    bearing: currentBearing,
    initMap,
    destroyMap,
    updateLayers,
    setBaseMapStyle,
    ...camara,
  };
};
