import type { Pagina } from '~/shared/types/paginacion';
import type { Periodo } from '~/shared/types/periodo';
import type { EjecucionEtl, MuestraDescartada } from '~/shared/types/ejecucion';

/** Contrato de `/administracion/actividad-anac`. */
export interface Movimiento {
  numeroFila?: number;
  fechaUtc?: string;
  movimiento?: string;
  aeropuerto?: string;
  origen: string;
  destino: string;
  operador: string;
  clasificacion: string;
  calidad?: string;
  movimientosSalida?: number;
}
export interface Resumen {
  clasificacion: string;
  movimientos: number;
  despegues: number;
  aterrizajes: number;
}
export interface Revision {
  id?: string;
  revisionId?: string;
  estado: string;
  actualizadoEn: string;
  filasProcesadas: number;
  filasDescartadas?: number;
  uri: string;
  checksum?: string;
  vigente?: boolean;
}
export interface Resultado extends Pagina<Movimiento> {
  resumen: Resumen[];
  cobertura: Revision | null;
  fuente: string;
}
/** Ejecución ANAC: guarda en su configuración el mes importado. */
export type Ejecucion = EjecucionEtl & { instantaneaConfiguracion: { conexion: { periodo: Periodo } } };
export interface Identidad {
  codigo: string;
  aeropuertoId: string | null;
  nombre: string | null;
}
/** ANAC solo expone fila y motivo: la fila original puede contener datos personales. */
export type Muestra = Pick<MuestraDescartada, 'numeroFila' | 'motivo'>;
export interface Configuracion {
  fichaUrl: string;
  expresionCron: string;
  zonaHoraria: string;
  nombre: string;
  pausado: boolean;
}
