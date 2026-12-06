import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { CacheModule } from '../src/infraestructura/cache/cache.module.js';
import { RegistroCalentadores } from '../src/infraestructura/cache/calentamiento-cache.js';
import { avisarCambio } from '../src/infraestructura/cache/cambios-publicados.js';
import { LecturasCacheService } from '../src/infraestructura/cache/lecturas-cache.service.js';
import { RedisModule } from '../src/infraestructura/redis/redis.module.js';
import { RedisService } from '../src/infraestructura/redis/redis.service.js';

const opciones = {
  dominios: ['metricas' as const],
  recurso: 'calentamiento-e2e',
  parametros: { p: 1 },
  ttlSegundos: 60,
};

async function esperar(condicion: () => boolean, limiteMs = 10_000) {
  const limite = Date.now() + limiteMs;
  while (!condicion()) {
    if (Date.now() > limite) throw new Error('Tiempo de espera agotado');
    await new Promise((r) => setTimeout(r, 50));
  }
}

describe('Calentamiento de la caché con Redis y BullMQ reales', () => {
  let app: INestApplication;
  let cache: LecturasCacheService;
  let redis: RedisService;
  let consultas = 0;

  const limpiar = async () => {
    const cliente = redis.getClient();
    const claves = await cliente.keys('cache:*');
    if (claves.length) await cliente.del(...claves);
  };

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        RedisModule,
        CacheModule,
      ],
    }).compile();
    app = modulo.createNestApplication();
    await app.init();
    cache = app.get(LecturasCacheService);
    redis = app.get(RedisService);
    await limpiar();
    app.get(RegistroCalentadores).registrar({
      nombre: 'lectura-e2e',
      calentar: async () => {
        await cache.leer(opciones, () => Promise.resolve(++consultas));
        return { filas: 1 };
      },
    });
  });
  afterAll(async () => {
    await limpiar();
    await app.close();
  });

  it('tras invalidar, la clave se calienta antes de la primera lectura', async () => {
    await cache.leer(opciones, () => Promise.resolve(++consultas));
    expect(consultas).toBe(1);

    await avisarCambio('metricas'); // la publicación invalida y encola calentar-cache
    await esperar(() => consultas === 2);

    // El primer lector ya encuentra el valor calentado: no consulta la base.
    const aciertosAntes = cache.estadisticas().aciertos;
    expect(await cache.leer(opciones, () => Promise.resolve(++consultas))).toBe(
      2,
    );
    expect(consultas).toBe(2);
    expect(cache.estadisticas().aciertos).toBe(aciertosAntes + 1);
  }, 20_000); // más que la espera de `esperar` (10 s): bajo carga el timeout por defecto (5 s) cortaba antes
});
