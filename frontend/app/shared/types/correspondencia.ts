/**
 * Código de una fuente externa (ANAC, BTS, OurAirports, OpenFlights) que todavía no tiene
 * entidad en el catálogo, tal como se presenta para vincularlo. Cada fuente conserva su
 * propio contrato; esta es la vista común que comparten sus pantallas de vínculo.
 */
export interface CorrespondenciaPendiente {
  /** Única entre las filas listadas. */
  clave: string;
  /** Código o nombre con que la fuente publica la entidad. */
  titulo: string;
  /** Fuente, identificador interno u otro dato que ayude a elegir la entidad. */
  detalle?: string;
}

/** Catálogos con los que se puede vincular un código externo. */
export type EntidadVinculable = 'aeropuertos' | 'aerolineas';
