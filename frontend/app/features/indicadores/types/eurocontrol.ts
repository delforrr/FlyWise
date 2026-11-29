/** Contrato de `/administracion/indicadores/eurocontrol`. */
export type ProductoEurocontrol = "network" | "stakeholder";

export interface Indicador {
  instantaneaId: string;
  producto: string;
  atribucion: string;
  aviso: string;
  metodologia: string[][];
  uri: string;
  actualizadoEn: string;
  ambito: string;
  entidad: string;
  nombre: string;
  granularidad: string;
  desde: string;
  hasta: string;
  valores: Record<string, number | null>;
}
export interface Fuente {
  producto: ProductoEurocontrol;
  pausado: boolean;
  programacionUtc: string;
  ultimaEjecucion: {
    id: string;
    estado: string;
    mensaje_error: string | null;
    filas_procesadas: number;
    filas_descartadas: number;
  } | null;
}
export interface Instantanea {
  id: string;
  producto: string;
  actualizadoEn: string;
}

export interface FiltrosEurocontrol {
  producto: ProductoEurocontrol;
  /** Vacío no filtra. */
  ambito: string;
  granularidad: string;
  mes: string;
  entidad: string;
  instantaneaId: string;
}
