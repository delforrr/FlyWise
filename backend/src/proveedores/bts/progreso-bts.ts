import { createHash } from 'node:crypto';

/** Contadores de una corrida de BTS: alimentan el progreso, el fallo y el resumen de descartes. */
export class ProgresoBts {
  total = 0;
  procesadas = 0;
  descartadas = 0;
  sinCorrespondencia = 0;
  muestras = 0;
  readonly dias = new Set<string>();
  readonly hash = createHash('sha256');
  readonly porCausa = { identidad: 0, formato: 0, elegibilidad: 0 };

  resumenDescartes() {
    const { identidad, formato, elegibilidad } = this.porCausa;
    return `Descartes BTS: identidad ${identidad}, formato ${formato}, elegibilidad ${elegibilidad}`;
  }
}

/** Intento en curso de un mes BTS y su progreso. */
export interface ContextoBts {
  ejecucionId: string;
  intento: number;
  periodo: string;
  progreso: ProgresoBts;
}
