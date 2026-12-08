import { createHash } from 'node:crypto';
import type { Redis } from 'ioredis';
import {
  consumoOag,
  periodoFacturacionOag,
  PresupuestoOagAgotado,
  type PlanOag,
  type PresupuestoOag,
} from './aplicacion/presupuesto-oag.js';

// Cubre el mes y un margen: la llave vencida equivale a consumo 0 en el mes siguiente.
const VIGENCIA_MS = 40 * 24 * 60 * 60 * 1000;

/** El contador es de la suscripción (no de la ejecución) y nunca guarda la clave en claro. */
const llaveDe = (clave: string, periodo: string) =>
  `flywise:oag:consumo:${createHash('sha256').update(clave).digest('hex')}:${periodo}`;

type RedisPresupuesto = Pick<Redis, 'eval'>;

/**
 * Presupuesto mensual compartido por todos los workers en Redis. Cada petición enviada
 * consume una llamada, aunque OAG la rechace: contar de más es preferible a exceder el plan.
 * Con límite 0 no se cuenta ni se limita.
 */
export function presupuestoOag(
  redis: RedisPresupuesto,
  clave: string,
  { limite, diaRenovacion }: PlanOag,
  ahora: () => Date = () => new Date(),
): PresupuestoOag {
  const llave = () =>
    llaveDe(clave, periodoFacturacionOag(ahora(), diaRenovacion));
  return {
    async reservar() {
      if (limite <= 0) return;
      const usadas = Number(
        await redis.eval(
          `local usadas = tonumber(redis.call('GET', KEYS[1]) or '0')
           if usadas >= tonumber(ARGV[1]) then return -1 end
           usadas = redis.call('INCR', KEYS[1])
           redis.call('PEXPIRE', KEYS[1], ARGV[2])
           return usadas`,
          1,
          llave(),
          limite,
          VIGENCIA_MS,
        ),
      );
      if (usadas < 0) throw new PresupuestoOagAgotado();
    },
    async agotar() {
      if (limite <= 0) return;
      await redis.eval(
        `if tonumber(redis.call('GET', KEYS[1]) or '0') < tonumber(ARGV[1]) then
           redis.call('SET', KEYS[1], ARGV[1], 'PX', ARGV[2])
         end
         return 0`,
        1,
        llave(),
        limite,
        VIGENCIA_MS,
      );
    },
  };
}

/** Consumo del mes vigente de la suscripción. */
export async function leerConsumoOag(
  redis: Pick<Redis, 'get'>,
  clave: string,
  plan: PlanOag,
  ahora = new Date(),
) {
  const periodo = periodoFacturacionOag(ahora, plan.diaRenovacion);
  const usadas = Number((await redis.get(llaveDe(clave, periodo))) ?? 0);
  return consumoOag(periodo, usadas, plan);
}

/** Corrige el consumo de un período, por ejemplo con lo que ya se gastó fuera del sistema. */
export async function fijarConsumoOag(
  redis: Pick<Redis, 'set'>,
  clave: string,
  usadas: number,
  periodo: string,
) {
  await redis.set(llaveDe(clave, periodo), usadas, 'PX', VIGENCIA_MS);
}
