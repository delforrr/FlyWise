/** Nivel OTP-15 que clasifica el backend; el cliente solo lo presenta. */
export type NivelOtp = 'ALTA' | 'MEDIA' | 'BAJA' | 'SIN_OTP' | 'SIN_DATOS'

/** Puntualidad publicada de una ruta dirigida tal como la devuelve la API. */
export interface PuntualidadRuta {
  periodo: string | null
  aerolinea: { id: string; nombre: string } | null
  resultado: { otp15: number | null; nivel: NivelOtp }
}

export interface ExtremoRutaApi {
  id: string
  iata: string | null
  icao: string | null
  nombre: string
  ciudad: string | null
  pais: string
  codigoIsoPais?: string | null
  coordenadas: [number, number]
}

/** Ruta del mapa compuesta por el backend: ofertas agrupadas y puntualidad. */
export interface RutaMapaApi {
  id: string
  origen: ExtremoRutaApi
  destino: ExtremoRutaApi
  distanciaKm: number | null
  distanciaNm: number | null
  escalas: number
  aerolineas: { iata: string | null; nombre: string; puntualidad: PuntualidadAerolinea }[]
  puntualidad: PuntualidadRuta
}

export interface LecturaMapa {
  periodo: string | null
  aerolinea: PuntualidadRuta['aerolinea']
  rutas: RutaMapaApi[]
}

export interface PuntualidadAerolinea { otp15: number | null; nivel: NivelOtp }

export interface RouteAirline {
  codigoAerolinea: string
  nombreAerolinea: string
  /** OTP-15 individual de la aerolínea en la ruta y el mes elegidos. */
  puntualidad?: PuntualidadAerolinea
}

export interface FlightRoute {
  id: string
  origenId: string
  originIata: string
  originName: string
  originCity: string
  originCoordinates: [number, number]

  destinoId: string
  destinationIata: string
  destinationName: string
  destinationCity: string
  destinationCoordinates: [number, number]

  distanciaKm: number
  aerolineas: RouteAirline[]
  primaryAirline: string
  flightType: 'direct' | 'connecting'
  puntualidad: PuntualidadRuta
}
