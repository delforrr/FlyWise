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
