import type { ReferenciaCatalogo } from "~/features/catalogos/schemas/catalogos";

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
  origen: ReferenciaCatalogo;
  destino: ReferenciaCatalogo;
  aerolinea: ReferenciaCatalogo;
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
