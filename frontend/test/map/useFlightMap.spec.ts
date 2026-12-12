import { aeropuertoFixture } from "../fixtures/routes";
import { nextTick } from 'vue';
import { createPropertyExpression, latest } from '@maplibre/maplibre-gl-style-spec';
import { useCountryLocale } from '~/shared/composables/useCountryLocale';
import { SEED_AIRPORTS } from "../fixtures/seedData";
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { FlightRoute } from "../../app/shared/types/route";

import { useFlightMap } from "../../app/features/map/composables/useFlightMap";
import { useMapPerformance } from "../../app/features/map/composables/useMapPerformance";
import { Map as MapLibreMap } from "maplibre-gl";
import { MapboxOverlay } from "@deck.gl/mapbox";

// Mock de maplibre-gl y @deck.gl/mapbox
const mockEaseTo = vi.fn();
const mockZoomIn = vi.fn();
const mockZoomOut = vi.fn();
const mockFlyTo = vi.fn();
const mockFitBounds = vi.fn();
const mockSetStyle = vi.fn();
const mockRemove = vi.fn();
const mockAddControl = vi.fn();
const mockRemoveControl = vi.fn();
const mockSetWorkerUrl = vi.hoisted(() => vi.fn());

const mockMap = {
  getStyle: vi.fn(),
  isStyleLoaded: vi.fn(() => true),
  setLayoutProperty: vi.fn(),
  easeTo: mockEaseTo,
  zoomIn: mockZoomIn,
  zoomOut: mockZoomOut,
  flyTo: mockFlyTo,
  fitBounds: mockFitBounds,
  setStyle: mockSetStyle,
  remove: mockRemove,
  addControl: mockAddControl,
  removeControl: mockRemoveControl,
  getPitch: vi.fn(() => 30),
  getZoom: vi.fn(() => 2.5),
  getBearing: vi.fn(() => 0),
  loaded: vi.fn(() => true),
  resize: vi.fn(),
  on: vi.fn(),
  once: vi.fn(),
  setPixelRatio: vi.fn(),
  setMaxPitch: vi.fn(),
  setPitch: vi.fn(),
  dragRotate: { enable: vi.fn(), disable: vi.fn() },
  touchPitch: { enable: vi.fn(), disable: vi.fn() },
  touchZoomRotate: { enableRotation: vi.fn(), disableRotation: vi.fn() },
  keyboard: { enableRotation: vi.fn(), disableRotation: vi.fn() },
};

const mockOverlay = {
  setProps: vi.fn(),
  finalize: vi.fn(),
  pickObject: vi.fn(),
};

vi.mock("maplibre-gl", () => {
  class LngLatBounds {
    sw: unknown;
    ne: unknown;
    constructor(sw: unknown, ne: unknown) {
      this.sw = sw;
      this.ne = ne;
    }
    extend = vi.fn();
  }
  function MapMock() {
    return mockMap;
  }
  return {
    Map: vi.fn().mockImplementation(MapMock),
    setWorkerUrl: mockSetWorkerUrl,
    LngLatBounds,
    default: {
      Map: vi.fn().mockImplementation(MapMock),
      LngLatBounds,
    },
  };
});

vi.mock("maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url", () => ({
  default: "/_nuxt/maplibre-worker.js",
}));

vi.mock("@deck.gl/mapbox", () => {
  function OverlayMock() {
    return mockOverlay;
  }
  return {
    MapboxOverlay: vi.fn().mockImplementation(OverlayMock),
  };
});

const mockFlightSelection = {
  setHoveredEntity: vi.fn(),
  clearHoveredEntity: vi.fn(),
  setRoute: vi.fn(),
  setOrigin: vi.fn(),
  setDestination: vi.fn(),
  selectedRouteData: { value: null as Partial<FlightRoute> | null },
  selectedOrigin: { value: undefined },
  selectedDestination: { value: undefined },
  matchingRoutes: { value: [] as Partial<FlightRoute>[] },
};
vi.stubGlobal("useFlightSelection", () => mockFlightSelection);

describe("useFlightMap — Composable de Control de Cámara y Capas Aeronáuticas", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useMapPerformance().setPerformanceOverride({ isMobileOrTouch: false, isLowEnd: false });
    useState("catalog_airports", () => []).value = SEED_AIRPORTS.map(a => ({ ...a, id: a.iata }));
  });

  describe("Operaciones de cámara sin mapa inicializado (Resiliencia SSR)", () => {
    it("no lanza errores al invocar métodos de navegación cuando mapInstance es null", () => {
      const flightMap = useFlightMap();
      flightMap.destroyMap();

      expect(() => {
        flightMap.toggle3D();
        flightMap.resetNorth();
        flightMap.zoomIn();
        flightMap.zoomOut();
        flightMap.flyToAirport([-58.53, -34.82]);
        flightMap.fitRoute();
        flightMap.fitHub("EZE");
        flightMap.setBaseMapStyle("style-url");
      }).not.toThrow();

      expect(mockEaseTo).not.toHaveBeenCalled();
      expect(mockZoomIn).not.toHaveBeenCalled();
    });
  });

  describe("Navegación de Cámara con Mapa Inicializado", () => {
    beforeEach(() => {
      const flightMap = useFlightMap();
      flightMap.mapInstance.value = mockMap as unknown as typeof flightMap.mapInstance.value;
      flightMap.overlayInstance.value = mockOverlay as unknown as typeof flightMap.overlayInstance.value;
    });

    it("toggle3D() alterna a vista 2D cenital (pitch 0, bearing 0) si el pitch actual es > 0", () => {
      const flightMap = useFlightMap();
      flightMap.currentPitch.value = 35;

      flightMap.toggle3D();

      expect(mockEaseTo).toHaveBeenCalledWith({
        pitch: 0,
        bearing: 0,
        duration: 1000,
      });
    });

    it("toggle3D() alterna a perspectiva isométrica 3D (pitch 36) si el pitch actual es 0", () => {
      const flightMap = useFlightMap();
      flightMap.currentPitch.value = 0;
      flightMap.currentBearing.value = 45;

      flightMap.toggle3D();

      expect(mockEaseTo).toHaveBeenCalledWith({
        pitch: 36,
        bearing: 45,
        duration: 1000,
      });
    });

    it("resetNorth() restablece la brújula aeronáutica al rumbo 0° con animación suave", () => {
      const flightMap = useFlightMap();
      flightMap.resetNorth();

      expect(mockEaseTo).toHaveBeenCalledWith({
        bearing: 0,
        duration: 1000,
      });
    });

    it("zoomIn() y zoomOut() despachan comandos de acercamiento/alejamiento a MapLibre", () => {
      const flightMap = useFlightMap();
      flightMap.zoomIn();
      expect(mockZoomIn).toHaveBeenCalledWith({ duration: 400 });

      flightMap.zoomOut();
      expect(mockZoomOut).toHaveBeenCalledWith({ duration: 400 });
    });

    it("flyToAirport() centra la cámara en el aeropuerto especificado con parámetros aeronáuticos", () => {
      const flightMap = useFlightMap();
      flightMap.flyToAirport([-58.5358, -34.8222], 5);

      expect(mockFlyTo).toHaveBeenCalledWith({
        center: [-58.5358, -34.8222],
        zoom: 5,
        pitch: 40,
        speed: 1.2,
        curve: 1.42,
        essential: true,
      });
    });

    it("setBaseMapStyle() actualiza el estilo vectorial del mapa", () => {
      const flightMap = useFlightMap();
      flightMap.setBaseMapStyle("https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json");

      expect(mockSetStyle).toHaveBeenCalledWith(
        "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",
      );
    });

    it("updateLayers() actualiza las capas WebGL en la GPU a través de overlayInstance.setProps()", () => {
      const flightMap = useFlightMap();
      flightMap.updateLayers();

      expect(mockOverlay.setProps).toHaveBeenCalledTimes(1);
      expect(mockOverlay.setProps).toHaveBeenCalledWith(
        expect.objectContaining({
          layers: expect.any(Array),
        }),
      );
    });

    it("fitRoute() encuadra la cámara entre coordenadas de origen y destino con fitBounds", () => {
      const flightMap = useFlightMap();
      flightMap.fitRoute([-58.53, -34.82], [-80.29, 25.79]);

      expect(mockFitBounds).toHaveBeenCalledWith(
        [[-80.29, -34.82], [-58.53, 25.79]],
        expect.objectContaining({
          pitch: 35,
          duration: 1600,
          essential: true,
        }),
      );
    });

    it("fitRoute() utiliza selectedRouteData cuando no se pasan coordenadas explícitas", () => {
      const flightMap = useFlightMap();
      mockFlightSelection.selectedRouteData.value = {
        origen: aeropuertoFixture({ iata: "EZE", coordenadas: [-58.53, -34.82] }),
        destino: aeropuertoFixture({ iata: "MIA", coordenadas: [-80.29, 25.79] }),
      };

      flightMap.fitRoute();

      expect(mockFitBounds).toHaveBeenCalled();
      mockFlightSelection.selectedRouteData.value = null;
    });

    it("fitHub() encuadra las conexiones del aeropuerto o hace flyTo si no tiene rutas conectadas", () => {
      const flightMap = useFlightMap();

      // Hub con rutas conectadas en matchingRoutes (mock)
      mockFlightSelection.matchingRoutes.value = [
        { origen: aeropuertoFixture({ iata: "EZE", coordenadas: [-58, -34] }), destino: aeropuertoFixture({ iata: "MIA", coordenadas: [-80, 25] }) },
      ];
      flightMap.fitHub("EZE");
      expect(mockFitBounds).toHaveBeenCalled();

      // Hub sin rutas conectadas: debe hacer flyTo
      mockFlightSelection.matchingRoutes.value = [];
      flightMap.fitHub("EZE");
      expect(mockFlyTo).toHaveBeenCalledWith(
        expect.objectContaining({
          zoom: 5,
        }),
      );

      // Código inexistente: no falla y retorna temprano
      expect(() => flightMap.fitHub("NONEXISTENT")).not.toThrow();
    });

    it("destroyMap() remueve controles, destruye la instancia de mapa y resetea estados", () => {
      const flightMap = useFlightMap();
      flightMap.destroyMap();

      expect(mockMap.removeControl).toHaveBeenCalled();
      expect(mockMap.remove).toHaveBeenCalled();
      expect(flightMap.mapInstance.value).toBeNull();
      expect(flightMap.overlayInstance.value).toBeNull();
      expect(flightMap.isLoaded.value).toBe(false);
      expect(flightMap.currentPitch.value).toBe(0);
      expect(flightMap.currentZoom.value).toBe(0);
    });
  });

  describe("Inicialización del Mapa con initMap()", () => {
    it("instancia MapLibre GL, acopla MapboxOverlay y escucha eventos de navegación", () => {
      const flightMap = useFlightMap();
      flightMap.destroyMap();

      const container = document.createElement("div");
      flightMap.initMap(container, {
        center: [-58.5, -34.8],
        zoom: 4,
        pitch: 25,
        bearing: 10,
      });

      expect(mockSetWorkerUrl).toHaveBeenCalledWith("/_nuxt/maplibre-worker.js");
      expect(flightMap.mapInstance.value).toBeDefined();
      expect(flightMap.overlayInstance.value).toBeDefined();
      expect(mockMap.addControl).toHaveBeenCalled();
      expect(mockMap.on).toHaveBeenCalledWith("pitch", expect.any(Function));
      expect(mockMap.on).toHaveBeenCalledWith("zoom", expect.any(Function));
      expect(mockMap.on).toHaveBeenCalledWith("rotate", expect.any(Function));

      flightMap.destroyMap();
    });
  });
  it('localiza etiquetas al cargar y cambiar estilo sin perder formato, respaldo ni etiquetas numéricas', async () => {
    const map = useFlightMap(); map.destroyMap();
    const fields = new globalThis.Map<string, unknown>();
    mockMap.setLayoutProperty.mockImplementation((id: string, _property: string, value: unknown) => fields.set(id, value));
    const light = { layers: [
      { id: 'country', type: 'symbol', layout: { 'text-field': '{name_en}' } },
      { id: 'city', type: 'symbol', layout: { 'text-field': { stops: [[8, '{name_en}'], [13, '{name}']] } } },
      { id: 'number', type: 'symbol', layout: { 'text-field': '{housenumber}' } },
    ] };
    mockMap.getStyle.mockReturnValue(light);
    map.initMap(document.createElement('div'));
    const styleLoaded = mockMap.on.mock.calls.find(([event]) => event === 'style.load')?.[1];
    expect(styleLoaded).toBeTypeOf('function');
    styleLoaded();
    function label(id: string, properties: Record<string, string>, zoom = 9) {
      const compiled = createPropertyExpression(fields.get(id), 'layout.text-field', latest.layout_symbol['text-field']);
      if (compiled.result === 'error') throw new Error(JSON.stringify(compiled.value));
      return compiled.value.evaluate({ zoom }, { type: 1, properties }).toString();
    }
    expect(label('country', { 'name:es': 'Reino Unido', name_en: 'United Kingdom', name: 'United Kingdom' })).toBe('Reino Unido');
    expect(label('city', { 'name:es': '', name: 'London', name_en: 'London' })).toBe('London');
    expect(fields.has('number')).toBe(false);
    useCountryLocale().locale.value = 'en'; await nextTick();
    expect(label('country', { 'name:es': 'Reino Unido', name_en: 'United Kingdom' })).toBe('United Kingdom');
    mockMap.getStyle.mockReturnValue({ layers: [{ id: 'country', type: 'symbol', layout: { 'text-field': ['format', ['coalesce', ['get', 'name:en'], ['get', 'name']], { 'font-scale': 1.2 }] } }] });
    useCountryLocale().locale.value = 'es'; await nextTick(); styleLoaded();
    expect(label('country', { 'name:es': 'Reino Unido', 'name:en': 'United Kingdom', name: 'United Kingdom' })).toBe('Reino Unido');
    const style = fields.get('country') as unknown[];
    expect(style[0]).toBe('format'); expect(style[2]).toEqual({ 'font-scale': 1.2 });
    mockMap.isStyleLoaded.mockReturnValue(false);
    useCountryLocale().locale.value = 'en'; await nextTick();
    const idle = mockMap.once.mock.calls.find(([event]) => event === 'idle')?.[1];
    expect(idle).toBeTypeOf('function');
    mockMap.isStyleLoaded.mockReturnValue(true); idle();
    expect(label('country', { 'name:es': 'Reino Unido', 'name:en': 'United Kingdom' })).toBe('United Kingdom');
    map.destroyMap();
  });


  describe("Dispositivos móviles (2D estricto)", () => {
    beforeEach(() => {
      useFlightMap().destroyMap();
      vi.clearAllMocks();
      useMapPerformance().setPerformanceOverride({ isMobileOrTouch: true, isLowEnd: false });
    });

    it("no alterna a 3D y encuadra y vuela sin inclinación", () => {
      const map = useFlightMap();
      map.mapInstance.value = mockMap as unknown as typeof map.mapInstance.value;
      map.currentPitch.value = 0;
      map.toggle3D();
      map.fitRoute([-58.53, -34.82], [-80.29, 25.79]);
      map.flyToAirport([-58.53, -34.82], 5);
      expect(mockEaseTo).not.toHaveBeenCalled();
      expect(mockFitBounds).toHaveBeenCalledWith(expect.any(Object), expect.objectContaining({ pitch: 0 }));
      expect(mockFlyTo).toHaveBeenCalledWith(expect.objectContaining({ pitch: 0 }));
      map.destroyMap();
    });

    it("limita ambos canvas y consulta el objeto solo al tocar", () => {
      const map = useFlightMap();
      map.initMap(document.createElement("div"));
      const mapProps = vi.mocked(MapLibreMap).mock.calls[0]![0];
      const overlayProps = vi.mocked(MapboxOverlay).mock.calls[0]![0];
      expect(overlayProps.useDevicePixels).toBe(mapProps.pixelRatio);
      expect(overlayProps._pickable).toBe(false);
      const aeropuerto = { ...SEED_AIRPORTS[0]!, id: SEED_AIRPORTS[0]!.iata };
      mockOverlay.pickObject.mockReturnValue({ object: aeropuerto });
      overlayProps.onClick?.({ x: 10, y: 20 } as Parameters<NonNullable<typeof overlayProps.onClick>>[0], {} as never);
      expect(mockOverlay.pickObject).toHaveBeenCalledWith({ x: 10, y: 20, radius: 12 });
      expect(mockFlightSelection.setOrigin).toHaveBeenCalledWith(aeropuerto.id);
      expect(mockOverlay.setProps).toHaveBeenLastCalledWith({ _pickable: false });
      map.destroyMap();
    });

    it("al cambiar de perfil actualiza el render sin mover la cámara", () => {
      useMapPerformance().setPerformanceOverride({ isMobileOrTouch: false });
      const map = useFlightMap();
      map.initMap(document.createElement("div"));
      vi.clearAllMocks();
      useMapPerformance().setPerformanceOverride({ isMobileOrTouch: true });
      map.aplicarPerfil();
      expect(mockMap.setMaxPitch).toHaveBeenCalledWith(0);
      expect(mockMap.dragRotate.disable).toHaveBeenCalledOnce();
      expect(mockOverlay.setProps).toHaveBeenCalledWith(expect.objectContaining({ _pickable: false }));
      expect(mockFitBounds).not.toHaveBeenCalled();
      expect(mockFlyTo).not.toHaveBeenCalled();
      map.destroyMap();
    });
  });
});

describe('fallo al crear el mapa', () => {
  it('libera lo creado y marca falloInicio en lugar de quedar cargando', () => {
    vi.mocked(MapLibreMap).mockImplementationOnce(() => { throw new Error('WebGL no disponible'); });
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const flightMap = useFlightMap();
    flightMap.destroyMap();
    flightMap.initMap(document.createElement('div'));
    expect(flightMap.falloInicio.value).toBe(true);
    expect(flightMap.mapInstance.value).toBeNull();
    expect(flightMap.isLoaded.value).toBe(false);
    error.mockRestore();
  });
});
