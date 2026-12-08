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
  nombre: string;
  pausado: boolean;
  expresionCron: string;
  zonaHoraria: string;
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
  entidad: string;
  instantaneaId: string;
}

/** Entidad publicada que no coincide con ningún registro del catálogo. */
export interface SinCorrespondencia {
  codigo: string;
  nombre: string;
}
