import type { Periodo } from '~/shared/types/periodo'

/** Resumen público de la red del último período publicado (GET /metricas/resumen). */
export interface ResumenRed {
  periodo: Periodo | null
  /** OTP-15 ponderado por vuelos (%); null si no hay período publicado. */
  otp15: number | null
  rutasConMetrica: number
  aerolineasConMetrica: number
}
