import { createHash } from 'node:crypto';

/** Contadores de una corrida de BTS: alimentan el progreso, el fallo y el resumen de descartes. */
export class ProgresoBts {
  total = 0;
  procesadas = 0;
  descartadas = 0;
  sinCorrespondencia = 0;
  muestras = 0;
  /** Tamaño del CSV sin comprimir (0 si no se conoce) y cuánto se leyó. */
  bytesTotales = 0;
  bytesLeidos = 0;
  readonly dias = new Set<string>();
  readonly hash = createHash('sha256');
  readonly porCausa = { identidad: 0, formato: 0, elegibilidad: 0 };

  /**
   * Filas que tendría el mes según la porción leída del CSV. Sin tamaño conocido son
   * las leídas, que el avance trata como total desconocido.
   */
  totalEstimado() {
    if (!this.bytesTotales || !this.bytesLeidos) return this.total;
    const leido = Math.min(1, this.bytesLeidos / this.bytesTotales);
    return Math.ceil(this.total / leido);
  }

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
