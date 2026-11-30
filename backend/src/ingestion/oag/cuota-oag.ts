import { createHash } from 'node:crypto';
import { setTimeout } from 'node:timers/promises';
import type { Redis } from 'ioredis';
import type { CuotaOag } from '../../adapters/oag/flight-info.js';

export function cuotaOag(
  redis: Pick<Redis, 'eval'>,
  clave: string,
  intervaloMs: number,
): CuotaOag {
  const hash = createHash('sha256').update(clave).digest('hex');
  const llave = `flywise:oag:cuota:${hash}`;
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
