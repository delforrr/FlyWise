import { createHash } from 'node:crypto';
import type { CausaDescarteVra } from './adaptador/operacion-vra.js';

/** Contadores de una corrida del VRA: alimentan el progreso, el fallo y el resumen de descartes. */
export class ProgresoVra {
  total = 0;
  procesadas = 0;
  descartadas = 0;
  muestras = 0;
  /** Tamaño del CSV (0 si no se conoce) y cuánto se leyó. */
  bytesTotales = 0;
  bytesLeidos = 0;
  readonly dias = new Set<string>();
  readonly hash = createHash('sha256');
  readonly porCausa: Record<CausaDescarteVra, number> = {
    identidad: 0,
    formato: 0,
    elegibilidad: 0,
  };

  /** Filas que tendría el mes según la porción leída; sin tamaño conocido, las leídas. */
  totalEstimado() {
    if (!this.bytesTotales || !this.bytesLeidos) return this.total;
    return Math.ceil(
      this.total / Math.min(1, this.bytesLeidos / this.bytesTotales),
    );
  }

  resumenDescartes() {
    const { identidad, formato, elegibilidad } = this.porCausa;
    return `Descartes VRA: identidad ${identidad}, formato ${formato}, elegibilidad ${elegibilidad}`;
  }
}

/** Intento en curso de un mes del VRA y su progreso. */
export interface ContextoVra {
  ejecucionId: string;
  intento: number;
  periodo: string;
  progreso: ProgresoVra;
}
