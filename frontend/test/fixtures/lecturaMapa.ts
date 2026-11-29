import type { ExtremoRutaApi } from "~/shared/types/airport";
import type { LecturaMapa, NivelOtp, RutaMapaApi } from "~/shared/types/route";
import { puntualidadFixture } from "./routes";

export const extremoFixture = (id: string, iata: string | null = id.toUpperCase(), extra: Partial<ExtremoRutaApi> = {}): ExtremoRutaApi => ({
  id, iata, icao: null, nombre: `Aeropuerto ${id}`, ciudad: null, pais: "Argentina", codigoIsoPais: null, coordenadas: [-58, -34], ...extra,
});

/** Ruta como la compone el backend, con su puntualidad ya clasificada. */
export function rutaMapaFixture(
  origen: string | ExtremoRutaApi, destino: string | ExtremoRutaApi,
  { otp15 = null, nivel = "SIN_DATOS", aerolineas = [{ iata: "AR", nombre: "Operador" }], escalas = 0 }:
  { otp15?: number | null; nivel?: NivelOtp; aerolineas?: RutaMapaApi["aerolineas"]; escalas?: number } = {},
): RutaMapaApi {
  const o = typeof origen === "string" ? extremoFixture(origen) : origen;
  const d = typeof destino === "string" ? extremoFixture(destino) : destino;
  return {
    id: `${o.id}/${d.id}/${escalas}`, origen: o, destino: d, distanciaKm: 100, distanciaNm: 54, escalas, aerolineas,
    puntualidad: puntualidadFixture(otp15, nivel),
  };
}

export const lecturaFixture = (rutas: RutaMapaApi[], periodo: string | null = "2026-08"): LecturaMapa => ({
  periodo, aerolinea: null, rutas,
});
