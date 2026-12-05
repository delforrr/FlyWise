import { ArcLayer, ScatterplotLayer, TextLayer } from "@deck.gl/layers";
import type { Layer } from "@deck.gl/core";
import type { Aeropuerto } from "~/shared/types/airport";
import type { FlightRoute } from "~/shared/types/route";
import { getOtpColor } from "./mapUtils";
import { tieneResultado } from "~/shared/utils/nivelOtp";

export interface BuildLayersOptions {
  isLight: boolean;
  selectedOrigin?: string | null;
  selectedDestination?: string | null;
  matchingRoutes: FlightRoute[];
  aeropuertos?: Aeropuerto[];
  currentZoom?: number;
  enableRadarRings?: boolean;
  enableLODLabels?: boolean;
}

/** Hubs más relevantes a nivel mundial: limitan las etiquetas en la vista general. */
export const MEGA_HUBS_IATA = new Set<string>([
  "ATL", "LHR", "JFK", "DXB", "HND", "CDG", "FRA", "SIN", "AMS",
  "EZE", "MAD", "BOG", "MEX", "SCL", "GRU", "LAX", "ORD", "MIA",
  "SYD", "ICN", "YYZ", "PTY", "LIM", "BCN", "DOH",
]);

/** Sin selección, con LOD activo y zoom general (< 4) solo se etiquetan los mega-hubs. */
export function getLabelAirports(
  aeropuertos: Aeropuerto[],
  { hasSelection, currentZoom = 2.5, enableLODLabels = false }:
    { hasSelection: boolean; currentZoom?: number; enableLODLabels?: boolean },
): Aeropuerto[] {
  if (hasSelection || !enableLODLabels || currentZoom >= 4) return aeropuertos;
  return aeropuertos.filter((a) => MEGA_HUBS_IATA.has(a.iata));
}

/**
 * Determina los aeropuertos visibles según el estado de selección
 */
export function getVisibleAirports(
  hasSelection: boolean,
  orig?: string | null,
  dest?: string | null,
  visibleRoutes: FlightRoute[] = [],
  aeropuertos: Aeropuerto[] = [],
): Aeropuerto[] {
  const activeAirportIatas = new Set<string>();
  if (hasSelection && orig) activeAirportIatas.add(orig);
  if (hasSelection && dest) activeAirportIatas.add(dest);

  for (const r of visibleRoutes) {
    activeAirportIatas.add(r.origen.id);
    activeAirportIatas.add(r.destino.id);
  }

  return aeropuertos.filter((a) => activeAirportIatas.has(a.id));
}

/**
 * Genera las capas activas de WebGL (ArcLayer, ScatterplotLayer y Halo Rings).
 * Las capas solo reciben los aeropuertos de las conexiones visibles o seleccionados.
 */
export function buildFlightMapLayers(options: BuildLayersOptions) {
  const { isLight, selectedOrigin: orig, selectedDestination: dest, matchingRoutes } = options;
  const hasSelection = Boolean(orig || dest);
  const hasBoth = Boolean(orig && dest);
  const isSelectedDirection = (route: FlightRoute) =>
    route.origen.id === orig && route.destino.id === dest;
  const isReverseDirection = (route: FlightRoute) =>
    route.origen.id === dest && route.destino.id === orig;
  const arcRoutes = hasBoth && matchingRoutes.some(isSelectedDirection)
    ? matchingRoutes.filter(route => !isReverseDirection(route))
    : matchingRoutes;
  const isDirectActive = (route: FlightRoute) => hasBoth &&
    (isSelectedDirection(route) || isReverseDirection(route));
  // Sin resultado publicado, el arco gris queda detrás de los medidos salvo que sea el tramo elegido.
  const sinResultado = (route: FlightRoute) => !tieneResultado(route.puntualidad.resultado.nivel);
  const colorRuta = (route: FlightRoute) => {
    const alpha = isDirectActive(route) ? 255 : hasBoth ? 140 : hasSelection ? 240 : 220;
    return getOtpColor(
      route.puntualidad.resultado.nivel,
      sinResultado(route) && !isDirectActive(route) ? Math.round(alpha * 0.6) : alpha,
    );
  };

  // 2. Aeropuertos visibles (despejar pantalla si hay selección, o todos si está en vista general)
  const visibleAirports = getVisibleAirports(
    hasSelection,
    orig,
    dest,
    matchingRoutes,
    options.aeropuertos,
  );

  // 3. Aeropuertos activos seleccionados (origen y/o destino para halos de radar)
  const activeSelectedAirports = visibleAirports.filter(
    (a) => a.id === orig || a.id === dest,
  );

  const { currentZoom, enableRadarRings = true, enableLODLabels } = options;
  const labelAirports = getLabelAirports(visibleAirports, { hasSelection, currentZoom, enableLODLabels });

  const layers: (Layer | false)[] = [
    // Capa de Arcos Geodésicos 3D (Rutas y puntualidad OTP-15)
    new ArcLayer<FlightRoute>({
      id: "flight-rutas-arc",
      data: arcRoutes,
      pickable: true,
      autoHighlight: true,
      highlightColor: isLight ? [2, 132, 199, 255] : [56, 189, 248, 255],
      greatCircle: true,
      getSourcePosition: (d: FlightRoute) => d.origen.coordenadas,
      getTargetPosition: (d: FlightRoute) => d.destino.coordenadas,
      getSourceColor: colorRuta,
      getTargetColor: colorRuta,
      getWidth: (d: FlightRoute) => {
        if (!hasSelection) return sinResultado(d) ? 1.5 : 2.5;
        if (isDirectActive(d)) return 8.0;
        if (hasBoth) return 3.0;
        return 4.5;
      },
      widthMinPixels: 1,
      updateTriggers: {
        getWidth: [orig, dest],
        getSourceColor: [orig, dest],
        getTargetColor: [orig, dest],
      },
    }),

    // Capa de Anillo Exterior Sonar / Pulso Táctico para Hubs Activos
    // El anillo se omite en móviles y equipos modestos para reducir overdraw.
    enableRadarRings && new ScatterplotLayer<Aeropuerto>({
      id: "aeropuertos-radar-ring-outer",
      data: activeSelectedAirports,
      pickable: false,
      getPosition: (d: Aeropuerto) => d.coordenadas,
      getRadius: 280000,
      radiusMinPixels: 28,
      radiusMaxPixels: 58,
      stroked: true,
      filled: false,
      getLineColor: (d: Aeropuerto) => {
        if (d.id === orig) {
          return isLight ? [2, 132, 199, 90] : [56, 189, 248, 100];
        }
        return isLight ? [5, 150, 105, 90] : [16, 185, 129, 100];
      },
      lineWidthMinPixels: 1.5,
      lineWidthMaxPixels: 2.5,
      updateTriggers: {
        getLineColor: [orig, dest, isLight],
      },
    }),

    // Capa de Halo Radar / Glow para Hubs Activos (Origen / Destino)
    new ScatterplotLayer<Aeropuerto>({
      id: "aeropuertos-radar-halo",
      data: activeSelectedAirports,
      pickable: false,
      getPosition: (d: Aeropuerto) => d.coordenadas,
      getRadius: 160000,
      radiusMinPixels: 18,
      radiusMaxPixels: 38,
      stroked: true,
      filled: true,
      getFillColor: (d: Aeropuerto) => {
        if (d.id === orig) {
          return isLight ? [2, 132, 199, 45] : [56, 189, 248, 45]; // Aero Cyan translúcido
        }
        return isLight ? [5, 150, 105, 45] : [16, 185, 129, 45]; // Esmeralda translúcido
      },
      getLineColor: (d: Aeropuerto) => {
        if (d.id === orig) {
          return isLight ? [2, 132, 199, 200] : [56, 189, 248, 220]; // Stroke de pulso cyan
        }
        return isLight ? [5, 150, 105, 200] : [16, 185, 129, 220]; // Stroke de pulso esmeralda
      },
      lineWidthMinPixels: 2,
      lineWidthMaxPixels: 3.5,
      updateTriggers: {
        getFillColor: [orig, dest, isLight],
        getLineColor: [orig, dest, isLight],
      },
    }),

    // Capa de Nodos de Aeropuertos / Hubs
    new ScatterplotLayer<Aeropuerto>({
      id: "aeropuertos-nodes",
      data: visibleAirports,
      pickable: true,
      autoHighlight: true,
      highlightColor: isLight ? [2, 132, 199, 255] : [56, 189, 248, 255],
      getPosition: (d: Aeropuerto) => d.coordenadas,
      getRadius: (d: Aeropuerto) => (d.id === orig || d.id === dest ? 90000 : 25000),
      radiusMinPixels: 4,
      radiusMaxPixels: 16,
      getFillColor: (d: Aeropuerto) => {
        if (d.id === orig) {
          return isLight ? [2, 132, 199, 255] : [56, 189, 248, 255]; // Aero Cyan (Origen)
        }
        if (d.id === dest) {
          return isLight ? [5, 150, 105, 255] : [16, 185, 129, 255]; // Emerald (Destino)
        }
        return isLight ? [30, 41, 59, 230] : [222, 227, 232, 220];
      },
      getLineColor: (d: Aeropuerto) => {
        if (d.id === orig || d.id === dest) {
          return [255, 255, 255, 255];
        }
        return isLight ? [255, 255, 255, 255] : [37, 43, 46, 255];
      },
      stroked: true,
      lineWidthMinPixels: 2,
      updateTriggers: {
        getRadius: [orig, dest],
        getFillColor: [orig, dest, isLight],
        getLineColor: [orig, dest, isLight],
      },
    }),

    // Capa de Etiquetas IATA de Aeropuertos en WebGL
    new TextLayer<Aeropuerto>({
      id: "aeropuertos-labels",
      data: labelAirports,
      pickable: true,
      getPosition: (d: Aeropuerto) => d.coordenadas,
      getText: (d: Aeropuerto) => d.iata,
      getSize: (d: Aeropuerto) => (d.id === orig || d.id === dest ? 13 : 11),
      sizeUnits: "pixels",
      sizeMinPixels: 9,
      sizeMaxPixels: 16,
      getColor: (d: Aeropuerto) => {
        if (d.id === orig)
          return isLight ? [2, 132, 199, 255] : [56, 189, 248, 255];
        if (d.id === dest)
          return isLight ? [5, 150, 105, 255] : [16, 185, 129, 255];
        return isLight ? [15, 23, 42, 230] : [222, 227, 232, 230];
      },
      fontFamily: "JetBrains Mono, monospace, sans-serif",
      fontWeight: "bold",
      getTextAnchor: "middle",
      getAlignmentBaseline: "top",
      getPixelOffset: [0, 14],
      background: true,
      getBackgroundColor: () =>
        isLight ? [255, 255, 255, 180] : [15, 20, 24, 180],
      backgroundPadding: [4, 2, 4, 2],
      updateTriggers: {
        getSize: [orig, dest],
        getColor: [orig, dest, isLight],
        getBackgroundColor: [isLight],
      },
    }),
  ];

  return layers.filter((capa): capa is Layer => capa !== false);
}
