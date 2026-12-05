import * as maplibregl from 'maplibre-gl';
import type { Map } from 'maplibre-gl';
import type { Ref, ShallowRef } from 'vue';
import { useCatalog } from '~/features/map/composables/useCatalog';
import { margenAdaptativo, margenGlobal, type MargenCamara } from '../utils/camaraMapa';
import { useGlobalMap } from './useGlobalMap';
import { useMapPerformance } from './useMapPerformance';
import type { Coordenadas } from '~/shared/types/geo';

/** Movimientos de cámara sobre el mapa compartido: encuadres de hub, ruta y vista global. */
export function useCamaraMapa(mapa: ShallowRef<Map | null>, inclinacion: Ref<number>, rumbo: Ref<number>) {
  const { aeropuertos } = useCatalog();
  const { selectedRouteData, selectedOrigin, selectedDestination, matchingRoutes } = useFlightSelection();
  const globalMap = useGlobalMap();
  const { allow3D } = useMapPerformance();
  /** En móviles y táctiles la vista es estrictamente 2D. */
  const inclinar = (pitch: number) => (allow3D.value ? pitch : 0);

  function flyToAirport(coords: Coordenadas | { lon: number; lat: number }, zoom = 6): void {
    if (!mapa.value) return;
    const center: Coordenadas = Array.isArray(coords) ? coords : [coords.lon, coords.lat];
    mapa.value.flyTo({ center, zoom, pitch: inclinar(40), speed: 1.2, curve: 1.42, essential: true });
  }

  /** Encuadra un hub con todas sus conexiones; sin conexiones, vuela hasta él. */
  function fitHub(aeropuertoId: string): void {
    if (!mapa.value) return;
    const aeropuerto = aeropuertos.value.find(a => a.id === aeropuertoId);
    if (!aeropuerto) return;
    const conectadas = matchingRoutes.value.filter(r => r.origen.id === aeropuertoId || r.destino.id === aeropuertoId);
    if (!conectadas.length) {
      flyToAirport(aeropuerto.coordenadas, 5);
      return;
    }
    const limites = new maplibregl.LngLatBounds(aeropuerto.coordenadas, aeropuerto.coordenadas);
    for (const ruta of conectadas) {
      limites.extend(ruta.origen.coordenadas);
      limites.extend(ruta.destino.coordenadas);
    }
    mapa.value.fitBounds(limites, { padding: margenAdaptativo(), pitch: inclinar(35), duration: 1600, essential: true });
  }

  /** Encuadra una ruta; sin extremos explícitos usa la ruta elegida o, si no hay, el hub elegido. */
  function fitRoute(
    origen?: Coordenadas,
    destino?: Coordenadas,
    opciones?: { pitch?: number; duration?: number; padding?: MargenCamara },
  ): void {
    if (!mapa.value) return;
    if (!origen || !destino) {
      if (selectedRouteData.value) {
        origen = selectedRouteData.value.origen.coordenadas;
        destino = selectedRouteData.value.destino.coordenadas;
      } else if (selectedOrigin.value) return fitHub(selectedOrigin.value);
      else if (selectedDestination.value) return fitHub(selectedDestination.value);
    }
    if (!origen || !destino) return;
    const limites = new maplibregl.LngLatBounds(origen, origen);
    limites.extend(destino);
    mapa.value.fitBounds(limites, {
      padding: opciones?.padding ?? margenAdaptativo(),
      pitch: inclinar(opciones?.pitch ?? 35),
      duration: opciones?.duration ?? 1600,
      essential: true,
    });
  }

  /** Encuadra las rutas visibles de la vista global; con una selección activa no mueve la cámara. */
  function fitGlobal(): void {
    if (!mapa.value || selectedOrigin.value || selectedDestination.value) return;
    const rutas = globalMap.visibleRoutes.value;
    if (!rutas.length) return;
    const limites = new maplibregl.LngLatBounds();
    for (const ruta of rutas) {
      limites.extend(ruta.origen.coordenadas);
      limites.extend(ruta.destino.coordenadas);
    }
    mapa.value.fitBounds(limites, { padding: margenGlobal(), maxZoom: 5, pitch: inclinar(30), duration: 1200 });
  }

  /** Alterna entre la vista cenital (2D) y la inclinada (3D) conservando el rumbo. */
  function toggle3D(): void {
    if (!mapa.value || !allow3D.value) return;
    if (inclinacion.value > 0) mapa.value.easeTo({ pitch: 0, bearing: 0, duration: 1000 });
    else mapa.value.easeTo({ pitch: 36, bearing: rumbo.value, duration: 1000 });
  }

  const resetNorth = () => mapa.value?.easeTo({ bearing: 0, duration: 1000 });
  const zoomIn = () => mapa.value?.zoomIn({ duration: 400 });
  const zoomOut = () => mapa.value?.zoomOut({ duration: 400 });

  return { flyToAirport, fitHub, fitRoute, fitGlobal, toggle3D, resetNorth, zoomIn, zoomOut };
}
