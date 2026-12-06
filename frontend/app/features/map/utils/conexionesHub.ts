import type { FlightRoute, NivelOtp } from "~/shared/types/route";

export type FiltroConexion = "all" | "high" | "delayed";
export type OrdenConexion = "otp-desc" | "cancel-asc" | "demora-asc" | "dist-desc" | "dist-asc" | "ciudad-asc";

/** El extremo de la ruta que no es el hub elegido, con el IATA del hub para el tramo. */
export interface DestinoConectado {
  id: string;
  iata: string;
  ciudad: string;
  nombre: string;
  hubIata: string;
}

export function destinoConectado(ruta: FlightRoute, hubId?: string | null): DestinoConectado {
  const [hub, otro] = hubId === ruta.origen.id ? [ruta.origen, ruta.destino] : [ruta.destino, ruta.origen];
  return { id: otro.id, iata: otro.iata, ciudad: otro.ciudad, nombre: otro.nombre, hubIata: hub.iata };
}

// Los filtros agrupan los niveles que ya clasificó el backend.
const NIVELES_POR_FILTRO: Record<Exclude<FiltroConexion, "all">, NivelOtp[]> = {
  high: ["ALTA"],
  delayed: ["MEDIA", "BAJA"],
};

export function enFiltroConexion(ruta: FlightRoute, filtro: FiltroConexion): boolean {
  return filtro === "all" || NIVELES_POR_FILTRO[filtro].includes(ruta.puntualidad.resultado.nivel);
}

/** Coincide por IATA, ciudad o nombre del destino conectado, o por la aerolínea principal. */
export function coincideBusquedaConexion(ruta: FlightRoute, busqueda: string, hubId?: string | null): boolean {
  const texto = busqueda.trim().toLowerCase();
  if (!texto) return true;
  const destino = destinoConectado(ruta, hubId);
  return [destino.iata, destino.ciudad, destino.nombre, ruta.primaryAirline].some(campo => campo.toLowerCase().includes(texto));
}

export function ordenarConexiones(rutas: FlightRoute[], orden: OrdenConexion, hubId?: string | null): FlightRoute[] {
  const otp = (ruta: FlightRoute) => ruta.puntualidad.resultado.otp15 ?? -1;
  // Menos es mejor: sin dato (null) queda al final, como en el orden por OTP.
  const menorPrimero = (valor: (ruta: FlightRoute) => number | null) => (a: FlightRoute, b: FlightRoute) =>
    (valor(a) ?? Infinity) - (valor(b) ?? Infinity) || 0;
  const comparar: Record<OrdenConexion, (a: FlightRoute, b: FlightRoute) => number> = {
    "otp-desc": (a, b) => otp(b) - otp(a),
    "cancel-asc": menorPrimero(ruta => ruta.puntualidad.resultado.tasaCancelacion),
    "demora-asc": menorPrimero(ruta => ruta.puntualidad.resultado.demoraPromedioMin),
    "dist-desc": (a, b) => b.distanciaKm - a.distanciaKm,
    "dist-asc": (a, b) => a.distanciaKm - b.distanciaKm,
    "ciudad-asc": (a, b) => destinoConectado(a, hubId).ciudad.localeCompare(destinoConectado(b, hubId).ciudad),
  };
  return [...rutas].sort(comparar[orden]);
}
