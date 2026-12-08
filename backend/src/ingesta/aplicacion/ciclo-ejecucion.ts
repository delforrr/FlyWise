/**
 * Ciclo de vida de un intento de ejecución, común a todas las fuentes: reservar
 * el intento, procesar, publicar y, si algo falla, registrar el fallo.
 */

import type { CausaFallo } from './causa-fallo.js';

export type EstadoEjecucion =
  'pending' | 'running' | 'ready' | 'completed' | 'failed' | 'omitted';

/** Columnas de la ejecución que una fuente puede fijar además del estado. */
export interface CambiosEjecucion {
  iniciadoEn?: string | null;
  finalizadoEn?: string | null;
  checksumFuente?: string | null;
  filasTotales?: number;
  filasProcesadas?: number;
  filasInsertadas?: number;
  filasDescartadas?: number;
  filasExcluidas?: number;
  /** Detalle propio de la fuente; en un fallo guarda `{ causa }`. */
  resultado?: { causa: CausaFallo };
}

export const CONTADORES_EN_CERO = Object.freeze({
  filasTotales: 0,
  filasProcesadas: 0,
  filasInsertadas: 0,
  filasDescartadas: 0,
  filasExcluidas: 0,
});

export interface InicioIntento<Tx> {
  ejecucionId: string;
  intento: number;
  /** Estado leído antes de reservar: si cambió, otro proceso tomó la ejecución. */
  desde: { estado: EstadoEjecucion; intento: number };
  cambios?: CambiosEjecucion;
  evento?: string;
  antes?: (tx: Tx) => Promise<unknown>;
  despues?: (tx: Tx) => Promise<unknown>;
}

export interface FalloIntento<Tx> {
  ejecucionId: string;
  intento: number;
  /** Estados desde los que el fallo aplica; en cualquier otro no se escribe nada. */
  desde: EstadoEjecucion[];
  /** Quedan intentos: se conserva el estado y solo se anota el error. */
  reintenta?: boolean;
  mensaje: string;
  /** Texto del evento, cuando agrega detalle al mensaje de la ejecución. */
  evento?: string;
  cambios?: CambiosEjecucion;
  despues?: (tx: Tx) => Promise<unknown>;
}

export interface RegistroIntentos<Tx> {
  /** Reserva el intento; false si la ejecución ya no está como se leyó. */
  iniciar(inicio: InicioIntento<Tx>): Promise<boolean>;
  fallar(fallo: FalloIntento<Tx>): Promise<unknown>;
  /** Aviso de un intento que terminó sin error; no debe lanzar. */
  terminado?(ejecucionId: string, duracionMs: number): Promise<unknown>;
}

export interface Desenlace<Tx> {
  /** Fallo a persistir; ausente si la cola reintenta sin tocar la ejecución. */
  fallo?: FalloIntento<Tx>;
  lanzar: unknown;
}

export interface PasosEjecucion<Preparado, Resultado, Tx> {
  procesar(): Promise<Preparado>;
  publicar(preparado: Preparado): Resultado | Promise<Resultado>;
  desenlace(error: unknown): Desenlace<Tx> | Promise<Desenlace<Tx>>;
  /** Qué hacer si el intento no se pudo reservar; por defecto, nada. */
  reemplazada?(): never;
}

export class CicloEjecucion<Tx = unknown> {
  constructor(private readonly registro: RegistroIntentos<Tx>) {}

  async ejecutar<Preparado, Resultado>(
    inicio: InicioIntento<Tx>,
    pasos: PasosEjecucion<Preparado, Resultado, Tx>,
  ): Promise<Resultado | undefined> {
    if (!(await this.registro.iniciar(inicio))) return pasos.reemplazada?.();
    const comienzo = Date.now();
    try {
      const resultado = await pasos.publicar(await pasos.procesar());
      await this.registro.terminado?.(
        inicio.ejecucionId,
        Date.now() - comienzo,
      );
      return resultado;
    } catch (error) {
      const { fallo, lanzar } = await pasos.desenlace(error);
      if (fallo) await this.registro.fallar(fallo);
      throw lanzar;
    }
  }
}

const LARGO_MAXIMO_MENSAJE = 500;

/** Mensaje de un error, acotado para guardarlo en la ejecución. */
export const mensajeDeError = (error: unknown, alternativo: string) =>
  error instanceof Error
    ? error.message.slice(0, LARGO_MAXIMO_MENSAJE)
    : alternativo;
