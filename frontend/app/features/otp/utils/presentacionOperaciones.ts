import { PRESENTACION_NIVEL } from "~/shared/utils/nivelOtp";
import type { EstadoOperacion } from "../types/operaciones";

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
  { label: "ANAC Brasil", value: "ANAC_BRASIL" },
] as const;
