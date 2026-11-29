import type { Pagina } from '~/shared/services/http';
import type { Periodo } from '~/types/periodo';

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
export interface Ejecucion {
  id: string;
  estado: string;
  iniciadoEn: string | null;
  filasProcesadas: number;
  filasDescartadas: number;
  mensajeError: string | null;
  intento: number;
  instantaneaConfiguracion: { conexion: { periodo: Periodo } };
}
export interface Identidad {
  codigo: string;
  aeropuertoId: string | null;
  nombre: string | null;
}
export interface Muestra {
  numeroFila: number;
  motivo: string;
}
export interface Configuracion {
  fichaUrl: string;
  expresionCron: string;
  pausado: boolean;
}
