import { PRESENTACION_NIVEL } from "~/shared/utils/nivelOtp";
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
export interface Pagina<T> {
  datos: T[];
  total: number;
  pagina: number;
  limite: number;
}

export const etiquetasEstado: Record<EstadoOperacion, string> = {
  ARRIVED: "Llegó",
  CANCELLED: "Cancelado",
  DIVERTED: "Desviado",
  UNKNOWN: "Sin estado informado",
};

/** Presenta un instante UTC del backend; la ausencia es válida en cancelados y desvíos. */
export function horarioUtc(valor: string | null | undefined) {
  return valor ? `${valor.slice(0, 16).replace("T", " ")} UTC` : "Sin dato";
}

/** OTP-15 considera puntual hasta 15 min de demora: verde si cumple, rojo si no. */
export const UMBRAL_PUNTUAL_MINUTOS = 15;
export const colorDemora = (minutos: number) =>
  PRESENTACION_NIVEL[minutos <= UMBRAL_PUNTUAL_MINUTOS ? "ALTA" : "BAJA"].color;

/** Proveedores que ingieren operaciones (`servicio-operaciones.dto.ts` del backend). "todas" no filtra. */
export const fuentesOperacion = [
  { label: "Todas las fuentes", value: "todas" },
  { label: "OAG", value: "OAG" },
  { label: "BTS", value: "BTS" },
] as const;
