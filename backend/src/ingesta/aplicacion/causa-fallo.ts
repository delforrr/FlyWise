/** Por qué no se publicó una carga; la interfaz decide qué hacer a partir de la causa. */
export type CausaFallo =
  | 'NO_PUBLICADO'
  | 'FUENTE_NO_DISPONIBLE'
  | 'FORMATO_INVALIDO'
  | 'DESCARTES'
  | 'CUOTA'
  | 'INTERNO';

export class ErrorIngesta extends Error {
  constructor(
    readonly causa: CausaFallo,
    mensaje: string,
    opciones?: { cause?: unknown },
  ) {
    super(mensaje, opciones);
    this.name = 'ErrorIngesta';
  }
}

export const causaDe = (error: unknown): CausaFallo =>
  error instanceof ErrorIngesta ? error.causa : 'INTERNO';
