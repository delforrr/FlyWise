/** Forma pública de los aeropuertos que expone la API. */

/** Aplana el país normalizado en los campos `nombrePais` y `codigoIsoPais` de la API. */
export function withCountryCode<
  T extends { pais?: { codigoIso: string | null; nombre: string } | null },
>(row: T) {
  const { pais, ...airport } = row;
  return {
    ...airport,
    nombrePais: pais?.nombre ?? null,
    codigoIsoPais: pais?.codigoIso ?? null,
  };
}

export interface NearbyAirportResult {
  id: string;
  nombre: string;
  ciudad: string | null;
  nombrePais: string;
  codigoIsoPais: string | null;
  iata: string | null;
  icao: string | null;
  latitud: number;
  longitud: number;
  cantidadRutas: number;
  distanciaKm: number;
}
