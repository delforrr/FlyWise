import type { Aeropuerto } from './airport'
import type { FlightRoute } from './route'

/** Lo que el usuario apunta en el mapa: una ruta (arco) o un aeropuerto (nodo). */
export type ObjetoMapa = { tipo: 'route'; data: FlightRoute } | { tipo: 'airport'; data: Aeropuerto }

/** Objeto bajo el puntero y su posición en píxeles de pantalla. */
export type MapPickingInfo = (ObjetoMapa & { x: number; y: number }) | null
