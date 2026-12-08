import type { Aeropuerto, ExtremoRutaApi } from './airport'
import type { Periodo } from './periodo'
import type { AerolineaRef } from './aerolinea'

/** Nivel OTP-15 que clasifica el backend; el cliente solo lo presenta. */
export type NivelOtp = 'ALTA' | 'MEDIA' | 'BAJA' | 'SIN_OTP' | 'SIN_DATOS'

/** Resultado publicado por el backend; otp15 y los demás indicadores son null cuando no hay métrica. */
export interface ResultadoOtp {
  otp15: number | null
  nivel: NivelOtp
  /** Cancelados sobre vuelos con estado conocido (%); null sin base. */
  tasaCancelacion: number | null
  /** Demora media de llegada en minutos (negativa: adelanto); null sin base. */
  demoraPromedioMin: number | null
}

/** OTP-15 de una aerolínea en la ruta. */
export type PuntualidadAerolinea = ResultadoOtp

/** Puntualidad publicada de una ruta dirigida tal como la devuelve la API. */
export interface PuntualidadRuta {
  periodo: Periodo | null
  aerolinea: Pick<AerolineaRef, 'id' | 'nombre'> | null
  resultado: ResultadoOtp
  /** Mes anterior del que salen los datos, si el pedido no tiene. */
  datosDe?: Periodo
}

/** Aerolínea que opera una ruta del mapa, con su OTP-15 individual. */
export type AerolineaDeRuta = Pick<AerolineaRef, 'iata' | 'nombre'> & { puntualidad: PuntualidadAerolinea }

/** Ruta del mapa compuesta por el backend: ofertas agrupadas y puntualidad. */
export interface RutaMapaApi {
  id: string
  origen: ExtremoRutaApi
  destino: ExtremoRutaApi
  distanciaKm: number | null
  distanciaNm: number | null
  escalas: number
  aerolineas: AerolineaDeRuta[]
  puntualidad: PuntualidadRuta
}

export interface LecturaMapa {
  periodo: Periodo | null
  aerolinea: PuntualidadRuta['aerolinea']
  rutas: RutaMapaApi[]
}

export interface RouteAirline {
  codigoAerolinea: string
  nombreAerolinea: string
  /** OTP-15 individual de la aerolínea en la ruta y el mes elegidos. */
  puntualidad?: PuntualidadAerolinea
}

export interface FlightRoute {
  id: string
  origen: Aeropuerto
  destino: Aeropuerto
  distanciaKm: number
  /** Millas náuticas calculadas por el backend junto con los km. */
  distanciaNm: number
  aerolineas: RouteAirline[]
  primaryAirline: string
  flightType: 'direct' | 'connecting'
  puntualidad: PuntualidadRuta
}
