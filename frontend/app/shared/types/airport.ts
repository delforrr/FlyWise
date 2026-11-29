import type { Coordenadas } from './geo'

export interface Aeropuerto {
  id: string
  iata: string // Etiqueta visible con respaldo en ICAO o nombre.
  codigoIata?: string | null
  icao?: string
  nombre: string
  ciudad: string
  pais: string
  codigoIsoPais?: string | null
  coordenadas: Coordenadas
  cantidadConexiones?: number
}

/** Aeropuerto como referencia mínima: selectores y lecturas de otras entidades. */
export interface AeropuertoRef {
  id: string
  nombre: string
  iata: string | null
  icao: string | null
}

/** Aeropuerto de `/aeropuertos/*` (búsqueda, código, cercanos): coordenadas por separado. */
export interface AeropuertoCatalogoApi {
  id: string
  nombre: string
  ciudad: string | null
  nombrePais: string
  codigoIsoPais?: string | null
  iata: string | null
  icao: string | null
  latitud: number
  longitud: number
  cantidadRutas: number
}

/** Extremo de una ruta de `/rutas/explorar`: coordenadas ya en [longitud, latitud]. */
export interface ExtremoRutaApi {
  id: string
  iata: string | null
  icao: string | null
  nombre: string
  ciudad: string | null
  pais: string
  codigoIsoPais?: string | null
  coordenadas: Coordenadas
}

/**
 * Formas en que la API entrega un aeropuerto. Los contratos del backend difieren
 * (coordenadas, nombre del país, cantidad de rutas), así que solo se unifica su adaptación.
 */
export type AeropuertoApi = AeropuertoCatalogoApi | ExtremoRutaApi
