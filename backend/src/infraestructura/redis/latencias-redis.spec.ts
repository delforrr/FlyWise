import { LatenciasRedis, MUESTRAS_POR_RUTA } from './latencias-redis.js';
import type { RedisService } from './redis.service.js';

function crear() {
  const cadena = {
    lpush: jest.fn().mockReturnThis(),
    ltrim: jest.fn().mockReturnThis(),
    expire: jest.fn().mockReturnThis(),
    sadd: jest.fn().mockReturnThis(),
    exec: jest.fn().mockResolvedValue([]),
  };
  const client = {
    multi: jest.fn(() => cadena),
    smembers: jest.fn(),
    lrange: jest.fn(),
  };
  const redis = { getClient: () => client } as unknown as RedisService;
  return { latencias: new LatenciasRedis(redis), cadena, client };
}

describe('LatenciasRedis', () => {
  it('guarda la muestra en un buffer circular acotado por ruta', () => {
    const { latencias, cadena } = crear();
    latencias.registrar('GET /api/rutas/:id', 42);
    expect(cadena.lpush).toHaveBeenCalledWith(
      'flywise:latencias:GET /api/rutas/:id',
      '42',
    );
    expect(cadena.ltrim).toHaveBeenCalledWith(
      'flywise:latencias:GET /api/rutas/:id',
      0,
      MUESTRAS_POR_RUTA - 1,
    );
    expect(cadena.sadd).toHaveBeenCalledWith(
      'flywise:latencias:rutas',
      'GET /api/rutas/:id',
    );
  });

  it('no propaga un fallo de Redis a la petición medida', async () => {
    const { latencias, cadena } = crear();
    cadena.exec.mockRejectedValue(new Error('Redis caído'));
    expect(() => latencias.registrar('GET /x', 1)).not.toThrow();
    await new Promise((resolver) => setImmediate(resolver));
  });

  it('lee las muestras de todas las rutas como números', async () => {
    const { latencias, client } = crear();
    client.smembers.mockResolvedValue(['GET /a', 'GET /b']);
    client.lrange
      .mockResolvedValueOnce(['5', '7'])
      .mockResolvedValueOnce(['9']);
    expect(await latencias.leerMuestras()).toEqual({
      'GET /a': [5, 7],
      'GET /b': [9],
    });
  });
});
