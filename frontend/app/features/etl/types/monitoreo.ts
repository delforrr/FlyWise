import type { EstadoEjecucion } from '~/shared/types/ejecucion';

export interface ConteosTrabajos {
  waiting: number;
  active: number;
  completed: number;
  failed: number;
  delayed: number;
}

export interface ColaMonitoreo {
  nombre: string;
  pausada: boolean;
  trabajos: ConteosTrabajos;
}

export interface EjecucionActiva {
  id: string;
  servicioId: string;
  servicioNombre: string | null;
  proveedor: string | null;
  estado: EstadoEjecucion;
  periodo: string | null;
  intento: number;
  filasProcesadas: number;
  filasTotales: number;
  /** null: el total aún no se conoce (progreso indeterminado). */
  progresoPercent: number | null;
  iniciadoEn: string | null;
}

/** Evento `instantanea` del stream `GET /etl/monitoreo/stream`. */
export interface InstantaneaMonitoreo {
  generadoEn: string;
  colas: ColaMonitoreo[];
  ejecuciones: EjecucionActiva[];
}

export interface TotalesSistema {
  vuelos: number;
  rutas: number;
  rutasConMetricaOtp: number;
  aeropuertos: number;
  aerolineas: number;
  paises: number;
  metricasRuta: number;
}

export interface FuenteSistema {
  proveedor: string;
  registros: number;
  publicaciones: number;
  ultimoPeriodo: string | null;
  ultimaPublicacion: string | null;
  ultimaEjecucion: { ejecucionId: string; estado: string; creadoEn: string; finalizadoEn: string | null } | null;
}

export interface LatenciaEndpoint {
  endpoint: string;
  muestras: number;
  p50: number;
  p95: number;
  max: number;
}

/** Respuesta de `GET /administracion/estadisticas`. */
export interface EstadisticasSistema {
  generadoEn: string;
  totales: TotalesSistema;
  fuentes: FuenteSistema[];
  latencias: LatenciaEndpoint[];
}
