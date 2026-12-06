import { describe, it, expect, vi } from "vitest";
import {
  getVisibleAirports as getVisibleFromCatalog,
  buildFlightMapLayers,
  getLabelAirports,
  type BuildLayersOptions,
} from "../../app/features/map/utils/mapLayers";
import { SEED_AIRPORTS as AIRPORT_FIXTURES, SEED_ROUTES } from "../fixtures/seedData";
import type { FlightRoute, LecturaMapa, RutaMapaApi } from "../../app/shared/types/route";
import { puntualidadFixture, aeropuertoFixture } from "../fixtures/routes";
import type { Aeropuerto } from "../../app/shared/types/airport";

import { useCatalog } from "../../app/features/map/composables/useCatalog";
import { useGlobalMap } from "../../app/features/map/composables/useGlobalMap";

/** Los accesores de deck.gl se prueban como funciones puras sobre una ruta. */
type Accesor = (ruta: FlightRoute) => unknown;
const accesoresDe = (capa: { props: object } | undefined) => (capa?.props ?? {}) as Record<'getSourceColor' | 'getTargetColor' | 'getSourcePosition' | 'getTargetPosition' | 'getWidth', Accesor>;

const SEED_AIRPORTS = AIRPORT_FIXTURES.map(a => ({ ...a, id: a.iata }));
const getVisibleAirports = (hasSelection: boolean, origen?: string | null, destino?: string | null, rutas: FlightRoute[] = []) => getVisibleFromCatalog(hasSelection, origen, destino, rutas, SEED_AIRPORTS);
const origen = { id: 'airport-a', iata: 'EZE', icao: 'SAEZ', nombre: 'Ministro Pistarini', ciudad: 'Buenos Aires', pais: 'Argentina', codigoIsoPais: 'AR', coordenadas: [-58.5358, -34.8222] as [number, number] };
const destino = { id: 'airport-b', iata: null, icao: 'LEMD', nombre: 'Barajas', ciudad: 'Madrid', pais: 'España', coordenadas: [-3.5676, 40.4983] as [number, number] };
const waypointRuta: RutaMapaApi = {
  id: 'route-a', origen, destino, distanciaKm: 10000, distanciaNm: 5400, escalas: 0,
  aerolineas: [{ iata: 'AR', nombre: 'Aerolíneas Argentinas', puntualidad: { otp15: null, nivel: 'SIN_DATOS', tasaCancelacion: null, demoraPromedioMin: null } }],
  puntualidad: puntualidadFixture(null, 'SIN_DATOS'),
};
const lecturaDe = (rutas: RutaMapaApi[]): LecturaMapa => ({ periodo: '2026-08', aerolinea: null, rutas });

describe("mapLayers — Generación de Capas WebGL Deck.gl y Lógica Espacial", () => {
  describe("getVisibleAirports() — Filtrado reactivo de nodos aeroportuarios", () => {
    it("oculta todos los aeropuertos cuando el filtro global no tiene conexiones", () => {
      const result = getVisibleAirports(false, null, null, []);
      expect(result).toEqual([]);
    });

    it('muestra solo los extremos de las conexiones globales, también en etiquetas', () => {
      const rutas = SEED_ROUTES.slice(0, 1);
      const expected = getVisibleAirports(false, null, null, rutas);
      const ids = new Set(rutas.flatMap(r => [r.origen.id, r.destino.id]));
      expect(expected).toEqual(SEED_AIRPORTS.filter(a => ids.has(a.id)));
      const layers = buildFlightMapLayers({ isLight: true, aeropuertos: SEED_AIRPORTS, matchingRoutes: rutas });
      expect(layers.find(l => l.id === 'aeropuertos-labels')?.props.data).toEqual(expected);
      expect(layers.find(l => l.id === 'aeropuertos-nodes')?.props.data).toEqual(expected);
    });

    it("filtra solo los aeropuertos involucrados cuando hay un origen seleccionado", () => {
      const originIata = "EZE";
      const connectedRoutes = SEED_ROUTES.filter((r) => r.origen.iata === originIata);
      const result = getVisibleAirports(true, originIata, null, connectedRoutes);

      // Debe incluir el origen
      expect(result.some((a) => a.iata === originIata)).toBe(true);

      // Debe incluir los destinos de las rutas conectadas
      for (const route of connectedRoutes) {
        expect(result.some((a) => a.iata === route.destino.iata)).toBe(true);
      }

      // NO debe incluir aeropuertos no relacionados
      const unrelated = SEED_AIRPORTS.find(
        (a) =>
          a.iata !== originIata &&
          !connectedRoutes.some((r) => r.destino.iata === a.iata),
      );
      if (unrelated) {
        expect(result.some((a) => a.iata === unrelated.iata)).toBe(false);
      }
    });

    it("filtra solo los aeropuertos involucrados cuando hay un destino seleccionado", () => {
      const destIata = "MAD";
      const connectedRoutes = SEED_ROUTES.filter((r) => r.destino.iata === destIata);
      const result = getVisibleAirports(true, null, destIata, connectedRoutes);

      expect(result.some((a) => a.iata === destIata)).toBe(true);
      for (const route of connectedRoutes) {
        expect(result.some((a) => a.iata === route.origen.iata)).toBe(true);
      }
    });

    it("deduplica aeropuertos si un nodo aparece múltiples veces en las rutas activas", () => {
      const mockRoutes: FlightRoute[] = [
        {
          id: "R-1",
          numeroVuelo: "AR1300",
          aerolinea: "Aerolineas Argentinas",
          iataAerolinea: "AR",
          origen: aeropuertoFixture({ id: "EZE", iata: "EZE", ciudad: "Buenos Aires", coordenadas: [-58.5358, -34.8222] }),
          destino: aeropuertoFixture({ id: "MIA", iata: "MIA", ciudad: "Miami", coordenadas: [-80.2906, 25.7959] }),
          distanciaKm: 7100,
          puntualidad: puntualidadFixture(86.5, "ALTA"),
          vuelosTotales: 300,
          delayMinutesAvg: 12,
        },
        {
          id: "R-2",
          numeroVuelo: "AA900",
          aerolinea: "American Airlines",
          iataAerolinea: "AA",
          origen: aeropuertoFixture({ id: "EZE", iata: "EZE", ciudad: "Buenos Aires", coordenadas: [-58.5358, -34.8222] }),
          destino: aeropuertoFixture({ id: "MIA", iata: "MIA", ciudad: "Miami", coordenadas: [-80.2906, 25.7959] }),
          distanciaKm: 7100,
          puntualidad: puntualidadFixture(82.0, "MEDIA"),
          vuelosTotales: 250,
          delayMinutesAvg: 15,
        },
      ];

      const result = getVisibleAirports(true, "EZE", "MIA", mockRoutes);
      const iatas = result.map((a) => a.iata);
      const uniqueIatas = new Set(iatas);

      expect(iatas).toHaveLength(uniqueIatas.size);
      expect(result.some((a) => a.iata === "EZE")).toBe(true);
      expect(result.some((a) => a.iata === "MIA")).toBe(true);
    });

    it("maneja códigos IATA no registrados en SEED_AIRPORTS sin lanzar excepciones", () => {
      const result = getVisibleAirports(true, "XYZ_NON_EXISTENT", null, []);
      expect(Array.isArray(result)).toBe(true);
      expect(result.find((a) => a.iata === "XYZ_NON_EXISTENT")).toBeUndefined();
    });
  });

  describe("buildFlightMapLayers() — Construcción de Capas Deck.gl WebGL", () => {
    it("muestra el arco del sentido seleccionado cuando existe la vuelta", () => {
      const ida = { ...SEED_ROUTES[0]!, origen: aeropuertoFixture({ iata: "EZE", coordenadas: [-58, -34] }), destino: aeropuertoFixture({ iata: "COR", coordenadas: [-64, -31] }), puntualidad: puntualidadFixture(85, "MEDIA") };
      const vuelta = { ...ida, id: "vuelta", origen: ida.destino, destino: ida.origen, puntualidad: puntualidadFixture(null, "SIN_DATOS") };
      const options = { isLight: true, selectedOrigin: "EZE", selectedDestination: "COR" };
      const [arco] = buildFlightMapLayers({ ...options, matchingRoutes: [ida, vuelta] });
      expect(arco?.props.data).toEqual([ida]);
      const [arcoSinIda] = buildFlightMapLayers({ ...options, matchingRoutes: [vuelta] });
      expect(arcoSinIda?.props.data).toEqual([vuelta]);
    });

    it("muestra nodos y etiquetas en ambos extremos sin esperar al catálogo completo", async () => {
      vi.stubGlobal('$fetch', vi.fn().mockResolvedValue(lecturaDe([waypointRuta, waypointRuta])));
      const catalog = useCatalog();
      await catalog.loadRoutes('airport-a');
      const layers = buildFlightMapLayers({ isLight: false, matchingRoutes: catalog.rutas.value, aeropuertos: catalog.aeropuertos.value });

      for (const id of ['aeropuertos-nodes', 'aeropuertos-labels']) {
        const data = layers.find(layer => layer.id === id)?.props.data as Aeropuerto[];
        expect(data).toEqual([
          expect.objectContaining({ id: 'airport-a', iata: 'EZE', nombre: 'Ministro Pistarini', coordenadas: [-58.5358, -34.8222] }),
          expect.objectContaining({ id: 'airport-b', iata: 'LEMD', nombre: 'Barajas', coordenadas: [-3.5676, 40.4983] }),
        ]);
      }
    });

    it.each(['global', 'rutas'] as const)("mantiene el waypoint seleccionado desde %s mientras carga sus rutas sin esperar al catálogo completo", async source => {
      vi.stubGlobal('$fetch', vi.fn().mockResolvedValue(lecturaDe([waypointRuta])));
      if (source === 'global') await useGlobalMap().load();
      else await useCatalog().loadRoutes('airport-a');
      const layers = buildFlightMapLayers({
        isLight: false, selectedOrigin: 'airport-a', matchingRoutes: [],
        aeropuertos: useCatalog().aeropuertos.value,
      });
      for (const id of ['aeropuertos-nodes', 'aeropuertos-labels', 'aeropuertos-radar-halo']) {
        expect(layers.find(layer => layer.id === id)?.props.data).toEqual([
          expect.objectContaining({ id: 'airport-a', iata: 'EZE', pais: 'Argentina', codigoIsoPais: 'AR' }),
        ]);
      }
    });

    it("INVARIANTE RNF-02: Sin selección activa muestra las rutas recibidas del backend", () => {
      const options: BuildLayersOptions = {
        isLight: false,
        selectedOrigin: null,
        selectedDestination: null,
        aeropuertos: SEED_AIRPORTS,
        matchingRoutes: SEED_ROUTES,
      };

      const layers = buildFlightMapLayers(options);
      expect(layers.length).toBeGreaterThanOrEqual(3);

      const arcLayer = layers.find((l) => l.id === "flight-rutas-arc");
      expect(arcLayer).toBeDefined();
      // Verificamos que la capa de arcos no tenga datos a renderizar
      expect(arcLayer?.props.data).toEqual(SEED_ROUTES);
    });

    it("con selección activa genera datos en la capa ArcLayer con greatCircle = true", () => {
      const rutas = SEED_ROUTES.slice(0, 3);
      const options: BuildLayersOptions = {
        isLight: false,
        selectedOrigin: "EZE",
        selectedDestination: null,
        aeropuertos: SEED_AIRPORTS,
        matchingRoutes: rutas,
      };

      const layers = buildFlightMapLayers(options);
      const arcLayer = layers.find((l) => l.id === "flight-rutas-arc");

      expect(arcLayer).toBeDefined();
      expect(arcLayer?.props.data).toEqual(rutas);
      expect(arcLayer?.props.greatCircle).toBe(true);
      expect(arcLayer?.props.pickable).toBe(true);
    });

    it("configura capas de soporte: scatterplot de nodos core y capas de texto para etiquetas", () => {
      const options: BuildLayersOptions = {
        isLight: false,
        selectedOrigin: "EZE",
        selectedDestination: "MIA",
        aeropuertos: SEED_AIRPORTS,
        matchingRoutes: SEED_ROUTES.filter((r) => r.origen.iata === "EZE" && r.destino.iata === "MIA"),
      };

      const layers = buildFlightMapLayers(options);
      const nodesLayer = layers.find((l) => l.id === "aeropuertos-nodes");
      const labelsLayer = layers.find((l) => l.id === "aeropuertos-labels");
      const haloLayer = layers.find((l) => l.id === "aeropuertos-radar-halo");
      const ringLayer = layers.find((l) => l.id === "aeropuertos-radar-ring-outer");

      expect(nodesLayer).toBeDefined();
      expect(labelsLayer).toBeDefined();
      expect(haloLayer).toBeDefined();
      expect(ringLayer).toBeDefined();

      // Los halos de radar solo contienen los aeropuertos seleccionados
      const haloData = haloLayer?.props.data as Aeropuerto[];
      expect(haloData.map((a) => a.iata)).toEqual(expect.arrayContaining(["EZE", "MIA"]));
    });

    it("aplica esquema de colores contrastantes en modo claro (isLight = true)", () => {
      const optionsLight: BuildLayersOptions = {
        isLight: true,
        selectedOrigin: "EZE",
        selectedDestination: "MIA",
        aeropuertos: SEED_AIRPORTS,
        matchingRoutes: SEED_ROUTES.slice(0, 2),
      };

      const layersLight = buildFlightMapLayers(optionsLight);
      const arcLayer = layersLight.find((l) => l.id === "flight-rutas-arc");
      expect(arcLayer?.props.highlightColor).toEqual([2, 132, 199, 255]);
    });

    it("aplica esquema de colores en modo oscuro (isLight = false)", () => {
      const optionsDark: BuildLayersOptions = {
        isLight: false,
        selectedOrigin: "EZE",
        selectedDestination: "MIA",
        aeropuertos: SEED_AIRPORTS,
        matchingRoutes: SEED_ROUTES.slice(0, 2),
      };

      const layersDark = buildFlightMapLayers(optionsDark);
      const arcLayer = layersDark.find((l) => l.id === "flight-rutas-arc");
      expect(arcLayer?.props.highlightColor).toEqual([56, 189, 248, 255]);
    });

    it("evalúa correctamente los accesores de color getSourceColor y getTargetColor en las rutas", () => {
      const directRoute: FlightRoute = {
        id: "R-DIR",
        numeroVuelo: "TEST1",
        aerolinea: "Test Air",
        iataAerolinea: "TA",
        origen: aeropuertoFixture({ id: "EZE", iata: "EZE", ciudad: "Buenos Aires", coordenadas: [-58.5358, -34.8222] }),
        destino: aeropuertoFixture({ id: "MIA", iata: "MIA", ciudad: "Miami", coordenadas: [-80.2906, 25.7959] }),
        distanciaKm: 7100,
        puntualidad: puntualidadFixture(90.0, "ALTA"),
        vuelosTotales: 100,
        delayMinutesAvg: 10,
      };

      const options: BuildLayersOptions = {
        isLight: false,
        selectedOrigin: "EZE",
        selectedDestination: "MIA",
        aeropuertos: SEED_AIRPORTS,
        matchingRoutes: [directRoute],
      };

      const layers = buildFlightMapLayers(options);
      const arcLayer = layers.find((l) => l.id === "flight-rutas-arc");
      expect(arcLayer).toBeDefined();

      const { getSourceColor, getTargetColor } = accesoresDe(arcLayer);

      expect(typeof getSourceColor).toBe("function");
      expect(typeof getTargetColor).toBe("function");

      const colores = [
        ["ALTA", [16, 185, 129, 255]],
        ["MEDIA", [245, 158, 11, 255]],
        ["BAJA", [239, 68, 68, 255]],
        ["SIN_OTP", [148, 163, 184, 255]],
        ["SIN_DATOS", [148, 163, 184, 255]],
      ] as const;
      for (const [nivel, color] of colores) {
        const ruta = { ...directRoute, puntualidad: puntualidadFixture(null, nivel) };
        expect(getSourceColor(ruta)).toEqual(color);
        expect(getTargetColor(ruta)).toEqual(color);
      }
    });

    it("en la vista global atenúa y adelgaza los arcos sin resultado y deja 0 % en rojo pleno", () => {
      const base = SEED_ROUTES[0]!;
      const conNivel = (otp15: number | null, nivel: FlightRoute["puntualidad"]["resultado"]["nivel"]) =>
        ({ ...base, puntualidad: puntualidadFixture(otp15, nivel) });
      const cero = conNivel(0, "BAJA");
      const sinDatos = conNivel(null, "SIN_DATOS");
      const arcos = buildFlightMapLayers({ isLight: false, aeropuertos: SEED_AIRPORTS, matchingRoutes: [cero, sinDatos] })
        .find((l) => l.id === "flight-rutas-arc")!.props as unknown as {
          getSourceColor: (ruta: FlightRoute) => number[];
          getWidth: (ruta: FlightRoute) => number;
        };

      expect(arcos.getSourceColor(cero)).toEqual([239, 68, 68, 220]);
      expect(arcos.getSourceColor(sinDatos)).toEqual([148, 163, 184, 132]);
      expect(arcos.getWidth(cero)).toBe(2.5);
      expect(arcos.getWidth(sinDatos)).toBe(1.5);
    });

    it("soporta rutas con coordenadas en el antimeridiano (-180° / +180°) y polos sin distorsión", () => {
      const antimeridianRoute: FlightRoute = {
        id: "R-ANTI",
        numeroVuelo: "NZ1",
        aerolinea: "Air New Zealand",
        iataAerolinea: "NZ",
        origen: aeropuertoFixture({ iata: "AKL", ciudad: "Auckland", coordenadas: [174.79, -37.0] }),
        destino: aeropuertoFixture({ iata: "RAR", ciudad: "Rarotonga", coordenadas: [-159.8, -21.2] }),
        distanciaKm: 3000,
        puntualidad: puntualidadFixture(88.0, "ALTA"),
        vuelosTotales: 90,
        delayMinutesAvg: 8,
      };

      const options: BuildLayersOptions = {
        isLight: false,
        selectedOrigin: "AKL",
        selectedDestination: "RAR",
        aeropuertos: SEED_AIRPORTS,
        matchingRoutes: [antimeridianRoute],
      };

      const layers = buildFlightMapLayers(options);
      const arcLayer = layers.find((l) => l.id === "flight-rutas-arc");
      expect(arcLayer).toBeDefined();

      const { getSourcePosition: getSourcePos, getTargetPosition: getTargetPos } = accesoresDe(arcLayer);

      expect(getSourcePos(antimeridianRoute)).toEqual([174.79, -37.0]);
      expect(getTargetPos(antimeridianRoute)).toEqual([-159.8, -21.2]);
      expect(arcLayer?.props.greatCircle).toBe(true);
    });

    it("distingue el grosor y opacidad entre la ruta directa activa (8px) y rutas secundarias de escala (3px)", () => {
      const directRoute: FlightRoute = {
        id: "R-DIR",
        numeroVuelo: "AR1300",
        aerolinea: "Aerolineas Argentinas",
        iataAerolinea: "AR",
        origen: aeropuertoFixture({ id: "EZE", iata: "EZE", ciudad: "Buenos Aires", coordenadas: [-58.53, -34.82] }),
        destino: aeropuertoFixture({ id: "MIA", iata: "MIA", ciudad: "Miami", coordenadas: [-80.29, 25.79] }),
        distanciaKm: 7100,
        puntualidad: puntualidadFixture(85.0, "MEDIA"),
        vuelosTotales: 100,
        delayMinutesAvg: 10,
      };

      const connectingRoute: FlightRoute = {
        id: "R-CONN",
        numeroVuelo: "LA500",
        aerolinea: "LATAM",
        iataAerolinea: "LA",
        origen: aeropuertoFixture({ id: "EZE", iata: "EZE", ciudad: "Buenos Aires", coordenadas: [-58.53, -34.82] }),
        destino: aeropuertoFixture({ id: "SCL", iata: "SCL", ciudad: "Santiago", coordenadas: [-70.79, -33.39] }),
        distanciaKm: 1150,
        puntualidad: puntualidadFixture(78.0, "MEDIA"),
        vuelosTotales: 150,
        delayMinutesAvg: 18,
      };

      const options: BuildLayersOptions = {
        isLight: false,
        selectedOrigin: "EZE",
        selectedDestination: "MIA",
        aeropuertos: SEED_AIRPORTS,
        matchingRoutes: [directRoute, connectingRoute],
      };

      const layers = buildFlightMapLayers(options);
      const arcLayer = layers.find((l) => l.id === "flight-rutas-arc");
      const { getWidth, getSourceColor } = accesoresDe(arcLayer);

      // Ruta directa: grosor elevado 8.0
      expect(getWidth(directRoute)).toBe(8.0);
      // Conexión secundaria: grosor atenuado 3.0
      expect(getWidth(connectingRoute)).toBe(3.0);

      // Conexión secundaria: alpha atenuado (140)
      const connColor = getSourceColor(connectingRoute);
      expect(connColor[3]).toBe(140);
    });
  });
});

describe("mapLayers — nivel de detalle y anillos según el perfil", () => {
  const todos = AIRPORT_FIXTURES.map(a => ({ ...a, id: a.iata }));
  const menor = { ...todos[0]!, id: "ZZZ", iata: "ZZZ" };

  it("limita las etiquetas a mega-hubs solo sin selección y con zoom general", () => {
    const lista = [{ ...todos[0]!, id: "EZE", iata: "EZE" }, menor];
    const etiquetas = (opciones: Parameters<typeof getLabelAirports>[1]) => getLabelAirports(lista, opciones).map(a => a.iata);
    expect(etiquetas({ hasSelection: false, currentZoom: 3, enableLODLabels: true })).toEqual(["EZE"]);
    expect(etiquetas({ hasSelection: false, currentZoom: 4, enableLODLabels: true })).toEqual(["EZE", "ZZZ"]);
    expect(etiquetas({ hasSelection: true, currentZoom: 3, enableLODLabels: true })).toEqual(["EZE", "ZZZ"]);
  });

  it("omite el anillo exterior cuando el perfil lo desactiva", () => {
    const ids = buildFlightMapLayers({ isLight: false, matchingRoutes: [], enableRadarRings: false }).map(c => c.id);
    expect(ids).not.toContain("aeropuertos-radar-ring-outer");
    expect(ids).toContain("aeropuertos-radar-halo");
  });
});
