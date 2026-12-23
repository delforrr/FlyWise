import { createHash } from 'node:crypto';
import { setTimeout } from 'node:timers/promises';
import type { Redis } from 'ioredis';
import type { CuotaOag } from './adaptador/flight-info.js';
import { FalloTransitorioOag } from './adaptador/errores-oag.js';

/** Lo más que se aguarda con el trabajo abierto; una espera mayor se informa como fallo. */
const MAX_ESPERA_ABIERTA_MS = 120_000;

/**
 * Si la espera es una pausa por cuota y no la separación normal entre llamadas: las
 * cortas se aguardan con la carga en marcha, así que para el administrador no hay pausa.
 */
export const esPausaPorCuota = (esperaMs: number, intervaloMs: number) =>
  esperaMs > Math.max(MAX_ESPERA_ABIERTA_MS, intervaloMs);

const llaveDe = (clave: string) =>
  `flywise:oag:cuota:${createHash('sha256').update(clave).digest('hex')}`;

/** Milisegundos que faltan para poder volver a llamar a OAG con esa clave (0 si ya se puede). */
export async function esperaCuotaOag(
  redis: Pick<Redis, 'pttl'>,
  clave: string,
): Promise<number> {
  return Math.max(0, await redis.pttl(llaveDe(clave)));
}

export function cuotaOag(
  redis: Pick<Redis, 'eval'>,
  clave: string,
  intervaloMs: number,
): CuotaOag {
  const llave = llaveDe(clave);
  return {
    async reservar() {
      for (;;) {
        const espera = Number(
          await redis.eval(
            `local ttl = redis.call('PTTL', KEYS[1])
             local intervalo = tonumber(ARGV[1])
             if ttl > 0 then return ttl end
             if intervalo > 0 then
               redis.call('SET', KEYS[1], '1', 'PX', intervalo)
             end
             return 0`,
            1,
            llave,
            intervaloMs,
          ),
        );
        if (espera <= 0) return;
        // OAG puede pedir días: dormir dejaba la carga «en curso» sin avance ni motivo.
        if (esPausaPorCuota(espera, intervaloMs)) {
          const hasta = Date.now() + espera;
          const fecha = new Date(hasta).toISOString().slice(0, 16);
          throw new FalloTransitorioOag(
            `OAG pidió esperar hasta el ${fecha.replace('T', ' ')} UTC (cuota)`,
            hasta,
            undefined,
            'CUOTA',
          );
        }
        await setTimeout(espera);
      }
    },
    async pausar(hasta) {
      const espera = hasta - Date.now();
      if (espera <= 0) return;
      await redis.eval(
        `local espera = tonumber(ARGV[1])
         if redis.call('PTTL', KEYS[1]) < espera then
           redis.call('SET', KEYS[1], '1', 'PX', espera)
         end
         return 0`,
        1,
        llave,
        espera,
      );
    },
  };
}
