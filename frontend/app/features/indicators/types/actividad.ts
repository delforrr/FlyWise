import type { Pagina } from '~/shared/types/paginacion';
import type { Periodo } from '~/shared/types/periodo';
import type { MuestraDescartada } from '~/shared/types/ejecucion';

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
  actualizadoEn: string;
  filasProcesadas: number;
  uri: string;
}
export interface Resultado extends Pagina<Movimiento> {
  resumen: Resumen[];
  cobertura: Revision | null;
  fuente: string;
}
export interface Opciones {
  meses: Periodo[];
  clasificaciones: string[];
  calidades: string[];
}
export interface Identidad {
  codigo: string;
  movimientos: number;
  aeropuertoId: string | null;
  nombre: string | null;
  rechazado?: boolean;
}
export type EstadoVinculo = 'pendiente' | 'vinculada' | 'rechazada';
/** ANAC solo expone fila y motivo: la fila original puede contener datos personales. */
export type Muestra = Pick<MuestraDescartada, 'numeroFila' | 'motivo'>;
export interface Configuracion {
  fichaUrl: string;
  expresionCron: string;
  zonaHoraria: string;
  nombre: string;
  pausado: boolean;
}
