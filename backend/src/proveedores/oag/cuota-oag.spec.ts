import { jest } from '@jest/globals';
import type { ConfigService } from '@nestjs/config';
import type { RedisService } from '../../infraestructura/redis/redis.service.js';
import { ConsumoOagService } from './consumo-oag.service.js';
import { cuotaOag } from './cuota-oag.js';

/** Redis con las respuestas dadas, en orden, a cada `SET … NX` y a cada `PTTL`. */
function redisSimulado(turnos: ('OK' | null)[], esperas: number[] = []) {
  return {
    set: jest.fn(() => Promise.resolve(turnos.shift())),
    pttl: jest.fn(() => Promise.resolve(esperas.shift())),
  };
}

const LLAVE = expect.stringMatching(/^flywise:oag:cuota:[a-f0-9]{64}$/);

describe('cuota OAG', () => {
  it('con el turno libre lo toma y no espera', async () => {
    const redis = redisSimulado(['OK']);
    await cuotaOag(redis as never, 'clave', 1000).reservar();
    expect(redis.set.mock.calls).toEqual([[LLAVE, '1', 'PX', 1000, 'NX']]);
    expect(redis.pttl).not.toHaveBeenCalled();
  });

  it('con el turno ocupado espera lo que falta y lo vuelve a pedir', async () => {
    const redis = redisSimulado([null, 'OK'], [30]);
    const inicio = performance.now();
    await cuotaOag(redis as never, 'clave', 1000).reservar();
    // Un temporizador puede adelantarse hasta un milisegundo.
    expect(performance.now() - inicio).toBeGreaterThanOrEqual(29);
    expect(redis.set).toHaveBeenCalledTimes(2);
  });

  it('si la llave vence antes de leer la espera, no da el turno por tomado', async () => {
    const redis = redisSimulado([null, 'OK'], [-2]);
    await cuotaOag(redis as never, 'clave', 1000).reservar();
    expect(redis.set).toHaveBeenCalledTimes(2);
  });

  it('sin separación entre llamadas no reserva, pero respeta una pausa vigente', async () => {
    const libre = redisSimulado([], [-2]);
    await cuotaOag(libre as never, 'clave', 0).reservar();
    expect(libre.pttl).toHaveBeenCalledTimes(1);

    const pausado = redisSimulado([], [5, 5, -2]);
    await cuotaOag(pausado as never, 'clave', 0).reservar();
    expect(pausado.pttl).toHaveBeenCalledTimes(3);
    expect([libre.set, pausado.set].flatMap((s) => s.mock.calls)).toEqual([]);
  });

  it('ante una espera de días falla con el motivo en vez de dormir', async () => {
    const redis = redisSimulado([null], [416_000_000]);
    await expect(
      cuotaOag(redis as never, 'clave', 1000).reservar(),
    ).rejects.toMatchObject({
      message: expect.stringContaining('OAG pidió esperar hasta el'),
      causa: 'CUOTA',
      reintentarDesde: expect.any(Number),
    });
    expect(redis.set).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['la separación entre llamadas', 4_200, 0],
    [
      'una pausa breve de OAG, que se aguarda con la carga en marcha',
      60_000,
      0,
    ],
    ['una pausa por cuota', 416_000_000, 416_000_000],
  ])('la espera informada ante %s', async (_caso, ttl, esperada) => {
    const consumo = new ConsumoOagService(
      {
        get: (clave: string, porDefecto?: unknown) =>
          clave === 'OAG_SUBSCRIPTION_KEY' ? 'clave' : porDefecto,
      } as unknown as ConfigService,
      {
        getClient: () => ({ pttl: () => Promise.resolve(ttl) }),
      } as unknown as RedisService,
    );
    await expect(consumo.esperaMs()).resolves.toBe(esperada);
  });
});
