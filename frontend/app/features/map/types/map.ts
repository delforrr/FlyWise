import type { Aeropuerto } from '~/shared/types/airport'
import type { FlightRoute } from '~/shared/types/route'
import type { Periodo } from '~/shared/types/periodo'
import type { AerolineaRef } from '~/shared/types/aerolinea'

/** Lo que el usuario apunta en el mapa: una ruta (arco) o un aeropuerto (nodo). */
export type ObjetoMapa = { tipo: 'route'; data: FlightRoute } | { tipo: 'airport'; data: Aeropuerto }

/** Objeto bajo el puntero y su posición en píxeles de pantalla. */
export type MapPickingInfo = (ObjetoMapa & { x: number; y: number }) | null

/** Opciones del filtro de puntualidad del mapa (`/metricas/mapa/opciones`). */
export interface OpcionesPuntualidad {
  /** Último mes publicado de la ventana; null si no hay ninguno. */
  periodoInicial: Periodo | null
  /** Doce meses cerrados que acepta el backend, del más reciente al más antiguo. */
  periodos: Periodo[]
  /** Meses de la ventana con puntualidad publicada. */
  publicados: Periodo[]
  aerolineas: AerolineaRef[]
}

/** Indicadores externos de un tramo en un mes (`/metricas/mapa/contexto`). */
export interface ContextoRuta {
  actividad: { despegues: number } | null
  indicadores: { aeropuerto: string; desde: string; hasta: string; puntualidadLlegada: number }[]
}
