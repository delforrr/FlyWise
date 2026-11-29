/** Código de OurAirports u OpenFlights que todavía no tiene aeropuerto en el catálogo. */
export interface PendingIdentity {
  fuente: string;
  identificador: string;
  observacion: { nombre?: string; iata?: string; icao?: string };
  rechazadoEn?: string | null;
}
