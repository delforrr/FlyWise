import { MapboxOverlay } from "@deck.gl/mapbox";
import type { Layer } from "@deck.gl/core";
import type { useMapPerformance } from "../composables/useMapPerformance";
import type { ObjetoMapa } from "../types/map";
import { cambioPorClic, objetoDelMapa } from "./seleccionDesdeMapa";

/** Operaciones de selección que el overlay necesita para responder al puntero. */
export interface SeleccionOverlay {
  selectedOrigin: { value?: string | null };
  selectedDestination: { value?: string | null };
  setHoveredEntity: (entidad: ObjetoMapa & { x: number; y: number }) => void;
  clearHoveredEntity: () => void;
  setRoute: (origenId: string, destinoId: string) => void;
  setOrigin: (id?: string) => void;
  setDestination: (id: string) => void;
}

type PerformanceProfile = ReturnType<typeof useMapPerformance>;

export function getOverlayRenderProps(profile: PerformanceProfile) {
  return {
    useDevicePixels: profile.dpr.value,
    // Disable automatic GPU picking; touch/click explicitly queries once below.
    _pickable: profile.enableHoverPicking.value,
    pickingRadius: profile.isMobileOrTouch.value ? 12 : 6,
  };
}

export function createFlightOverlay(
  layers: Layer[],
  seleccion: SeleccionOverlay,
  profile: PerformanceProfile,
): MapboxOverlay {
  const overlay = new MapboxOverlay({
    interleaved: false,
    // luma.gl envuelve el contexto WebGL en modo depuración fuera de producción y baja los FPS;
    // en desarrollo queremos medir el rendimiento real del mapa.
    deviceProps: { debug: false },
    ...getOverlayRenderProps(profile),
    layers,
    getCursor: ({ isHovering }) => (isHovering ? "pointer" : "default"),
    onHover: (info) => {
      if (!profile.enableHoverPicking.value) return;
      const objeto = objetoDelMapa(info?.object);
      if (!objeto) return seleccion.clearHoveredEntity();
      seleccion.setHoveredEntity({ ...objeto, x: Math.round(info.x), y: Math.round(info.y) });
    },
    onClick: (info) => {
      let object: unknown = info?.object;
      if (!profile.enableHoverPicking.value) {
        overlay.setProps({ _pickable: true });
        try {
          object = overlay.pickObject({ x: info.x, y: info.y, radius: 12 })?.object;
        } finally {
          overlay.setProps({ _pickable: false });
        }
      }
      const objeto = objetoDelMapa(object);
      const cambio = objeto && cambioPorClic(objeto, seleccion.selectedOrigin.value, seleccion.selectedDestination.value);
      if (!cambio) return;
      if (cambio.accion === "ruta") seleccion.setRoute(cambio.origenId, cambio.destinoId);
      else if (cambio.accion === "destino") seleccion.setDestination(cambio.id);
      else if (cambio.id) seleccion.setOrigin(cambio.id);
      else seleccion.setOrigin();
    },
  });
  return overlay;
}
