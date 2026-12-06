import type { ConfigService } from '@nestjs/config';
import type { KeepJobs } from 'bullmq';

/**
 * Destino Redis compartido por BullMQ y por el cliente directo. Usuario y contraseña son
 * opcionales (el Redis local no los usa; el gestionado en Railway sí). `family: 0` deja que
 * la resolución DNS elija IPv4 o IPv6: la red privada de Railway solo ofrece IPv6.
 */
export function destinoRedis(config: Pick<ConfigService, 'get'>) {
  const username = config.get<string>('REDIS_USERNAME');
  const password = config.get<string>('REDIS_PASSWORD');
  return {
    host: config.get<string>('REDIS_HOST', 'localhost'),
    port: Number(config.get<number>('REDIS_PORT', 6379)),
    family: 0,
    ...(username ? { username } : {}),
    ...(password ? { password } : {}),
  };
}

// Redis solo guarda lo reciente; la auditoría duradera vive en PostgreSQL.
// Con noeviction, un historial sin tope terminaría rechazando escrituras.
const TRABAJOS_RETENIDOS: KeepJobs = Object.freeze({ count: 100 });
const PERIODICOS_RETENIDOS: KeepJobs = Object.freeze({ count: 10 });

/** Jobs de ejecuciones de usuario o programadas: se conserva más para diagnosticar. */
export const RETENCION_TRABAJO = Object.freeze({
  removeOnComplete: TRABAJOS_RETENIDOS,
  removeOnFail: TRABAJOS_RETENIDOS,
});

/** Barridos de recuperación y disparos de cron: ruido sin valor de auditoría. */
export const RETENCION_PERIODICA = Object.freeze({
  removeOnComplete: PERIODICOS_RETENIDOS,
  removeOnFail: PERIODICOS_RETENIDOS,
});

// El job OAG arrastra su checkpoint en `data` (~6 MiB con 10 000 filas) y solo el
// último fallido sirve para reanudar; si el job se retira, la reanudación vuelve
// a empezar la lectura, sin perder datos. Ver docs/redis-bullmq-baseline.md.
const OAG_RETENIDOS: KeepJobs = Object.freeze({ count: 5 });

/** Jobs de carga OAG: pocos, porque cada uno puede pesar megabytes. */
export const RETENCION_OAG = Object.freeze({
  removeOnComplete: OAG_RETENIDOS,
  removeOnFail: OAG_RETENIDOS,
});
