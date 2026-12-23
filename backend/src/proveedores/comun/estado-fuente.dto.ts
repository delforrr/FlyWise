import type { CargaDto } from './carga.dto.js';

/** Lo que impide o demora una carga y cómo terminó la última, igual para toda fuente. */
export interface EstadoFuenteDto {
  /** `null`: la fuente es pública. */
  credencial: boolean | null;
  pausado: boolean;
  /** Solo algunos de sus servicios están pausados. */
  parcial: boolean;
  /** `null`: la fuente no impone cuota. */
  esperaCuotaMs: number | null;
  /** Separación mínima entre llamadas, en las fuentes que la imponen. */
  intervaloLlamadasMs?: number;
  ultimaCarga: CargaDto | null;
  ultimoPeriodo: string | null;
}
