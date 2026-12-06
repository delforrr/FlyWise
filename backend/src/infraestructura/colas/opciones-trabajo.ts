import type { JobsOptions } from 'bullmq';
import { RETENCION_TRABAJO } from '../redis/redis.config.js';

type Retencion = Pick<JobsOptions, 'removeOnComplete' | 'removeOnFail'>;

/** Espera entre reintentos de operaciones de red (RNF-04). */
export const RETROCESO_EXPONENCIAL = Object.freeze({
  type: 'exponential',
  delay: 2000,
});

/** Opciones comunes de un trabajo: intentos, espera entre ellos y retención en Redis. */
export function opcionesTrabajo({
  intentos,
  retroceso = RETROCESO_EXPONENCIAL,
  retencion = RETENCION_TRABAJO,
}: {
  intentos: number;
  retroceso?: JobsOptions['backoff'];
  retencion?: Retencion;
}) {
  return {
    attempts: intentos,
    backoff: retroceso,
    ...retencion,
  } satisfies JobsOptions;
}
