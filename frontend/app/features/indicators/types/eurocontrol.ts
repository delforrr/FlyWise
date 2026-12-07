import type { EjecucionEtl } from '~/shared/types/ejecucion';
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
  ultimaEjecucion: EjecucionEtl | null;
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
