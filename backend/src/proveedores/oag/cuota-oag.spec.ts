import { jest } from '@jest/globals';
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
});
