import { watch } from 'vue';
import type { IControl, Map } from 'maplibre-gl';
import type { MapboxOverlay } from '@deck.gl/mapbox';
import { useCatalog } from '~/features/map/composables/useCatalog';
import { useCountryLocale } from '~/shared/composables/useCountryLocale';
import type { CAMARA_INICIAL } from '../utils/camaraMapa';
import { crearLocalizadorEtiquetas } from '../utils/localizadorEtiquetas';
import { buildFlightMapLayers } from '../utils/mapLayers';
import { createFlightOverlay, getOverlayRenderProps } from '../utils/flightOverlay';
import { applyMapRenderProfile, createBaseMap } from '../utils/maplibreRuntime';
import { useCamaraMapa } from './useCamaraMapa';
import { useGlobalMap } from './useGlobalMap';
import { observeMapPerformance, useMapPerformance } from './useMapPerformance';

// Un único mapa por aplicación: los controles del HUD y la vista comparten su estado.
const mapInstance = shallowRef<Map | null>(null);
const overlayInstance = shallowRef<MapboxOverlay | null>(null);
const isLoaded = ref<boolean>(false);
/** El mapa no pudo crearse (p. ej. sin WebGL): la vista lo informa en lugar de esperar para siempre. */
const falloInicio = ref<boolean>(false);
const currentPitch = ref<number>(0);
const currentZoom = ref<number>(0);
const currentBearing = ref<number>(0);
let stopLanguageWatch: (() => void) | null = null;
let resilienceTimer: ReturnType<typeof setTimeout> | null = null;
let stopPerformanceTracking: (() => void) | null = null;

/** Si el mapa no avisa que cargó en este tiempo, se lo da por listo para no bloquear la vista. */
const ESPERA_CARGA_MS = 800;

export const useFlightMap = () => {
  const { aeropuertos } = useCatalog();
  const seleccion = useFlightSelection();
  const { clearHoveredEntity, selectedOrigin, selectedDestination, matchingRoutes } = seleccion;
  const performance = useMapPerformance();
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
      currentZoom: currentZoom.value,
      enableRadarRings: performance.enableRadarRings.value,
      enableLODLabels: performance.enableLODLabels.value,
    });
  }

  function updateLayers(): void {
    overlayInstance.value?.setProps({ layers: buildLayers() });
  }

  function setBaseMapStyle(styleUrl: string): void {
    mapInstance.value?.setStyle(styleUrl);
  }

  /** Reaplica el perfil de render cuando cambia el dispositivo (giro, redimensionado). */
  function aplicarPerfil(): void {
    if (!mapInstance.value) return;
    applyMapRenderProfile(mapInstance.value, { allow3D: performance.allow3D.value, dpr: performance.dpr.value });
    overlayInstance.value?.setProps(getOverlayRenderProps(performance));
    clearHoveredEntity();
  }

  /** Crea MapLibre en el contenedor y le acopla Deck.gl. Solo en el cliente. */
  function initMap(container: HTMLElement | string, options?: Partial<typeof CAMARA_INICIAL>): void {
    if (!container || mapInstance.value) return;
    falloInicio.value = false;
    try {
      stopPerformanceTracking = observeMapPerformance();
      const map = createBaseMap(
        container,
        colorMode.value,
        { allow3D: performance.allow3D.value, dpr: performance.dpr.value },
        options,
      );
      mapInstance.value = map;
      stopLanguageWatch = watch(locale, crearLocalizadorEtiquetas(map, () => locale.value));

      const deckOverlay = createFlightOverlay(buildLayers(), seleccion, performance);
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
        handleReady();
      }, ESPERA_CARGA_MS);

      // Con un listener propio MapLibre no registra como error cada tesela que falla; queda como aviso.
      map.on('error', (e) => console.warn('[MapLibre]', e.error ?? e));
      map.on('pitch', () => { currentPitch.value = map.getPitch(); });
      map.on('zoom', () => { currentZoom.value = map.getZoom(); });
      map.on('rotate', () => { currentBearing.value = map.getBearing(); });
    } catch (err) {
      destroyMap();
      falloInicio.value = true;
      console.error('[FlyWise] No se pudo iniciar el mapa (MapLibre / Deck.gl):', err);
    }
  }

  function destroyMap(): void {
    stopLanguageWatch?.();
    stopLanguageWatch = null;
    stopPerformanceTracking?.();
    stopPerformanceTracking = null;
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
    falloInicio,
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
    aplicarPerfil,
    ...camara,
  };
};
