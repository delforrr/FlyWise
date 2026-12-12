/** Proveedores de operaciones de vuelo que alimentan el OTP-15. */
export type ProveedorOperaciones = 'OAG' | 'BTS' | 'ANAC_BRASIL';

export type EstadoEjecucion = 'pending' | 'running' | 'ready' | 'completed' | 'failed';

/** Ejecución (`ejecuciones`): común a catálogos, OTP e indicadores. */
export interface EjecucionEtl {
  id: string;
  /** Proveedor del servicio dueño de la ejecución. */
  proveedor: string;
  estado: EstadoEjecucion;
  intento: number;
  servicioId: string;
  filasTotales: number;
  filasProcesadas: number;
  filasInsertadas: number;
  filasDescartadas: number;
  /** Parte de las descartadas que se dejó afuera a propósito. */
  filasExcluidas?: number;
  /** Avance calculado por el backend; null si el total se desconoce. */
  progresoPercent?: number | null;
  iniciadoEn: string | null;
  finalizadoEn: string | null;
  mensajeError: string | null;
}

/** Fila descartada por una ejecución, con el motivo y un recorte de la fila original. */
export interface MuestraDescartada {
  id: string;
  intento: number;
  numeroFila: number;
  campo: string | null;
  motivo: string;
  muestraOriginal: string;
  creadoEn: string;
}
