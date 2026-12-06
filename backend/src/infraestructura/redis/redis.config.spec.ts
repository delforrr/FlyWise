import { ConfigService } from '@nestjs/config';
import { destinoRedis } from './redis.config.js';

describe('destinoRedis', () => {
  it('sin credenciales apunta al Redis local y no envía usuario ni contraseña', () => {
    expect(
      destinoRedis(new ConfigService<Record<string, unknown>>({})),
    ).toEqual({
      host: 'localhost',
      port: 6379,
      family: 0,
    });
  });

  it('incluye usuario y contraseña cuando están configurados (Redis gestionado)', () => {
    const destino = destinoRedis(
      new ConfigService<Record<string, unknown>>({
        REDIS_HOST: 'redis.railway.internal',
        REDIS_PORT: '6380',
        REDIS_USERNAME: 'default',
        REDIS_PASSWORD: 'secreto',
      }),
    );
    expect(destino).toEqual({
      host: 'redis.railway.internal',
      port: 6380,
      family: 0,
      username: 'default',
      password: 'secreto',
    });
  });
});
