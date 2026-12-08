import type { CargaFuente } from '~/shared/types/fuente';
import type { Periodo } from '~/shared/types/periodo';

/** Métricas de un tramo y mes (`GET /administracion/oag/puntualidad`), de cualquier fuente. */
export interface PuntualidadTramo {
  origenId: string;
  destinoId: string;
  origen: string | null;
  destino: string | null;
  otp15: number | null;
  tasaCancelacion: number | null;
  demoraPromedioMin: number | null;
  vuelosTotales: number;
  fuentes: string[];
}

/** Código de aerolínea que la última carga no encontró en el catálogo. */
export interface CodigoSinReconocer {
  codigo: string;
  filas: number;
}

export interface FiltrosOag {
  periodo: Periodo;
  origenId: string | null;
  destinoId: string | null;
  aerolineaId: string | null;
}

/** Llamadas del mes calendario UTC (`/administracion/oag/consumo`). */
export interface ConsumoOag {
  periodo: string;
  usadas: number;
  /** 0: sin límite configurado. */
  limite: number;
  restantes: number | null;
  renuevaEn: string;
}

export type EstadoTramoOag = 'pendiente' | 'leyendo' | 'completo' | 'parcial' | 'sin-cuota' | 'sin-datos' | 'interrumpido';

/** Cómo va o cómo terminó la lectura de un tramo. */
export interface InformeTramoOag {
  origenId: string;
  destinoId: string;
  origenCodigo: string;
  destinoCodigo: string;
  estado: EstadoTramoOag;
  paginas: number;
  paginasEsperadas: number | null;
  filas: number;
  filasEsperadas: number | null;
  descartadas: number;
  /** Última fecha de vuelo leída (`AAAA-MM-DD`). */
  hasta: string | null;
}

export interface AerolineaCargaOag {
  codigo: string;
  filas: number;
  descartadas: number;
}

export interface EstimacionOag {
  paginasRestantes: number;
  llamadas: number;
  cortaPorCuota: boolean;
  etaMs: number;
}

/** Avance de la última carga (`GET /administracion/oag/progreso`). */
export interface ProgresoOag {
  consumo: ConsumoOag;
  carga: CargaFuente | null;
  progreso: { tramos: InformeTramoOag[]; paginas: number; filas: number; descartadas: number; repeticiones: number } | null;
  aerolineas: AerolineaCargaOag[];
  estimacion: EstimacionOag | null;
}

/** Carga mensual del último mes cerrado (`GET /administracion/oag/campania`). */
export interface CampaniaOag {
  periodo: string;
  objetivo: number;
  cargadas: number;
  sinDatos: number;
  llamadasRestantes: number | null;
  quedaPorCargar: boolean;
}
