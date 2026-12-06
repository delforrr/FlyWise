import type { EjecucionEtl } from '~/shared/types/ejecucion';

/** Ejecución OAG (`GET /administracion/oag/ejecuciones`) con el tramo con el que se pidió. */
export type EjecucionOag = EjecucionEtl & {
  periodo: string | null;
  origenCodigo?: string;
  destinoCodigo?: string;
};

/** `GET /administracion/oag/estado`: lo que impide o demora una carga. */
export interface EstadoOag {
  credencialConfigurada: boolean;
  pausado: boolean;
  /** Espera vigente de la cuota compartida, en milisegundos. */
  esperaCuotaMs: number;
}
