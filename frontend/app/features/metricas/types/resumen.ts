import type { Periodo } from '~/shared/types/periodo'
import type { NivelOtp } from '~/shared/types/route'

/** Resumen público de la red del último período publicado (GET /metricas/resumen). */
export interface ResumenRed {
  periodo: Periodo | null
  /** OTP-15 ponderado por vuelos (%); null si no hay período publicado. */
  otp15: number | null
  /** Nivel que clasifica el backend con los umbrales de OTP-15. */
  nivel: NivelOtp
  rutasConMetrica: number
  aerolineasConMetrica: number
}
