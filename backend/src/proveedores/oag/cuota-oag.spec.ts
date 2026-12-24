import { jest } from '@jest/globals';
import type { ConfigService } from '@nestjs/config';
import type { RedisService } from '../../infraestructura/redis/redis.service.js';
import { ConsumoOagService } from './consumo-oag.service.js';
import { cuotaOag } from './cuota-oag.js';

describe('cuota OAG', () => {
  it('ante una espera de días falla con el motivo en vez de dormir', async () => {
    const redis = { eval: jest.fn(() => Promise.resolve(416_000_000)) };
    await expect(
      cuotaOag(redis as never, 'clave', 1000).reservar(),
    ).rejects.toMatchObject({
      message: expect.stringContaining('OAG pidió esperar hasta el'),
      causa: 'CUOTA',
      reintentarDesde: expect.any(Number),
    });
    expect(redis.eval).toHaveBeenCalledTimes(1);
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
