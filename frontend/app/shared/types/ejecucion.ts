/** Proveedores de operaciones de vuelo que alimentan el OTP-15. */
export type ProveedorOperaciones = 'OAG' | 'BTS';

export type EstadoEjecucion = 'pending' | 'running' | 'completed' | 'failed';

/** Ejecución ETL (`ejecuciones_etl`): común a catálogos, OTP e indicadores. */
export interface EjecucionEtl {
  id: string;
  fuente: string;
  estado: EstadoEjecucion;
  intento: number;
  procesoId: string | null;
  filasTotales: number;
  filasProcesadas: number;
  filasInsertadas: number;
  filasDescartadas: number;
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
