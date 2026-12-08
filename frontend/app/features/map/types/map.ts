import type { Aeropuerto } from '~/shared/types/airport'
import type { FlightRoute, NivelOtp } from '~/shared/types/route'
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
/** Un mes de la tendencia de un par; null cuando el mes no tiene métrica publicada. */
export interface PuntoTendencia {
  periodo: string
  vuelos: number
  otp15: number | null
  tasaCancelacion: number | null
  demoraPromedioMin: number | null
}

/** Doce meses cerrados, en orden: una serie del par (aerolinea null) y una por aerolínea. */
export interface TendenciaRuta {
  periodos: string[]
  series: { aerolinea: string | null; puntos: PuntoTendencia[] }[]
}

/** Alternativa A→X→B con vuelo directo en cada tramo. */
export interface ConexionEscala {
  escala: { id: string; iata: string | null; nombre: string; ciudad: string | null; pais: string }
  distanciaKm: number
  tramos: [TramoEscala, TramoEscala]
  /** Producto de los OTP-15 de los tramos: aproximación que no modela la conexión. */
  otp15Combinado: number | null
}
export interface TramoEscala { otp15: number | null; nivel: NivelOtp }
export interface ConexionesEscala { periodo: string | null; conexiones: ConexionEscala[] }

export interface ContextoRuta {
  actividad: {
    periodo: string
    despegues: number
    promedioDiario: number
    operadores: { nombre: string; despegues: number }[]
  } | null
  indicadores: { aeropuerto: string; desde: string; hasta: string; puntualidadLlegada: number; nombre: string; puntualidadSalida: number | null; llegadasPorDia: number | null; programacionOperada: number | null }[]
}
