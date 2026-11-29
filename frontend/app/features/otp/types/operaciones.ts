import type { AerolineaRef } from "~/shared/types/aerolinea";
import type { AeropuertoRef } from "~/shared/types/airport";

export type EstadoOperacion = "ARRIVED" | "CANCELLED" | "DIVERTED" | "UNKNOWN";

export interface HorariosOperacion {
  salidaProgramadaUtc: string | null;
  salidaRealUtc: string | null;
  llegadaProgramadaUtc: string | null;
  llegadaRealUtc: string | null;
}

/** Operación finalizada tal como la expone la lectura administrativa. */
export interface Vuelo {
  id: string;
  fuente: string;
  idRegistroFuente: string;
  /** Solo ADMIN recibe la ejecución ETL de procedencia. */
  ejecucionEtlId?: string | null;
  fechaVuelo: string;
  numeroVuelo: string;
  origenId: string;
  destinoId: string;
  aerolineaId: string;
  estado: EstadoOperacion;
  demoraLlegadaMinutos: number | null;
  horarios: HorariosOperacion | null;
  origen: Pick<AeropuertoRef, "id" | "nombre" | "iata">;
  destino: Pick<AeropuertoRef, "id" | "nombre" | "iata">;
  aerolinea: AerolineaRef;
}
export interface MetricaOperacion {
  vuelosTotales: number;
  vuelosCancelados: number;
  vuelosDesviados: number;
  vuelosPuntuales: number;
  otp15: number | null;
  pendiente: boolean;
  /** Mensaje interno: solo ADMIN. */
  errorActualizacion?: string | null;
  /** Indicador sin detalle para OPERATOR. */
  conErrorActualizacion?: boolean;
  actualizadoEn: string | null;
  fuentes: string[];
}
export interface DetalleOperacion extends Vuelo {
  metrica: MetricaOperacion | null;
}
