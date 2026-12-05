/** Código de OurAirports que todavía no tiene aeropuerto en el catálogo. */
export interface PendingIdentity {
  proveedor: string;
  identificador: string;
  observacion: { nombre?: string; iata?: string; icao?: string };
  rechazadoEn?: string | null;
}
