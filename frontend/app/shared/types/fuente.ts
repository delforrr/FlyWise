import type { EstadoEjecucion } from './ejecucion';
import type { Periodo } from './periodo';

export type CausaFallo =
  | 'NO_PUBLICADO' | 'FUENTE_NO_DISPONIBLE' | 'FORMATO_INVALIDO' | 'DESCARTES' | 'CUOTA' | 'INTERNO';

/** Una carga de cualquier fuente de indicadores. */
export interface CargaFuente {
  id: string;
  estado: EstadoEjecucion;
  periodo: Periodo | null;
  alcance: string | null;
  intento: number;
  filasProcesadas: number;
  filasDescartadas: number;
  /** Porcentaje de filas analizadas que se cargaron; null sin filas analizadas. */
  tasaExitoPercent: number | null;
  progresoPercent: number | null;
  causa: CausaFallo | null;
  mensajeError: string | null;
  iniciadoEn: string | null;
  finalizadoEn: string | null;
  reintentable: boolean;
  vigente: boolean;
}

export interface EstadoFuente {
  /** `null`: la fuente es pública. */
  credencial: boolean | null;
  pausado: boolean;
  parcial: boolean;
  esperaCuotaMs: number | null;
  /** Separación mínima entre llamadas, en las fuentes que la imponen. */
  intervaloLlamadasMs?: number;
  ultimaCarga: CargaFuente | null;
  ultimoPeriodo: Periodo | null;
}

/** Lo que una fuente ofrece para seguir y pedir sus cargas. */
export interface AdaptadorFuente {
  estado: (signal?: AbortSignal) => Promise<EstadoFuente>;
  ejecuciones: (signal?: AbortSignal) => Promise<CargaFuente[]>;
  /** `opcion` es lo propio de la fuente: mes o producto. */
  /** Falta cuando la fuente se carga desde el diálogo de Cargas. */
  ejecutar?: (opcion?: string) => Promise<unknown>;
  reintentar: (ejecucionId: string) => Promise<unknown>;
}
