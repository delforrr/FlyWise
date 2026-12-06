import { jest } from '@jest/globals';
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { createDatabase } from '../src/infraestructura/postgres/db.js';
import { PrismaService } from '../src/infraestructura/postgres/prisma.service.js';
import { ubicacionAeropuerto } from '../src/catalogo/aeropuertos/ubicacion.js';
import { RedisService } from '../src/infraestructura/redis/redis.service.js';
import { LecturasCacheService } from '../src/infraestructura/cache/lecturas-cache.service.js';
import { avisarCambio } from '../src/infraestructura/cache/cambios-publicados.js';
import { OtpService } from '../src/operaciones/otp/otp.service.js';
import { OtpRepository } from '../src/operaciones/otp/infraestructura/otp.repository.js';
import { LecturaMapaService } from '../src/operaciones/otp/lectura-mapa.service.js';
import { RutasService } from '../src/catalogo/rutas/rutas.service.js';
import { crearAeropuertoFixture } from './helpers/esquema-fixture.js';

const config = {
  get: (clave: string, porDefecto?: unknown) =>
    clave === 'REDIS_HOST'
      ? (process.env.REDIS_HOST ?? 'localhost')
      : clave === 'REDIS_PORT'
        ? Number(process.env.REDIS_PORT ?? 6379)
        : porDefecto,
};

const opciones = (recurso: string, ttlSegundos = 30) => ({
  dominios: ['metricas' as const],
  recurso,
  parametros: { p: 1 },
  ttlSegundos,
});

describe('Caché de lecturas con Redis y PostgreSQL reales', () => {
  let redis: RedisService;
  let cache: LecturasCacheService;
  const db = createDatabase();

  const limpiar = async () => {
    const cliente = redis.getClient();
    const claves = await cliente.keys('cache:v1:*');
    if (claves.length) await cliente.del(...claves);
  };

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({
      providers: [
        RedisService,
        LecturasCacheService,
        { provide: ConfigService, useValue: config },
      ],
    }).compile();
    await modulo.init();
    redis = modulo.get(RedisService);
    cache = modulo.get(LecturasCacheService);
    await limpiar();
  });
  afterAll(async () => {
    await limpiar();
    await redis.onModuleDestroy();
    await db.close();
  });
  afterEach(() => jest.restoreAllMocks());

  it('una lectura atrasada que rellena durante la promoción no deja la versión vieja como vigente', async () => {
    let publicada = 'rev-1';
    let lectorEmpezo!: () => void;
    const empezo = new Promise<void>((r) => (lectorEmpezo = r));
    let seguir!: () => void;
    const pausa = new Promise<void>((r) => (seguir = r));

    const atrasado = cache.leer(opciones('carrera-e2e'), async () => {
      const leida = publicada;
      lectorEmpezo();
      await pausa; // el lector queda a mitad de su consulta
      return leida;
    });
    await empezo;
    publicada = 'rev-2'; // la promoción se confirma...
    await avisarCambio('metricas'); // ...y avisa tras el commit
    seguir();
    expect(await atrasado).toBe('rev-1'); // su lectura nació antes de la promoción

    const siguiente = await cache.leer(opciones('carrera-e2e'), () =>
      Promise.resolve(publicada),
    );
    expect(siguiente).toBe('rev-2');
    // Y lo vigente queda guardado: la tercera lectura no consulta.
    const cargar = jest.fn(() => Promise.resolve('no debe usarse'));
    expect(await cache.leer(opciones('carrera-e2e'), cargar)).toBe('rev-2');
    expect(cargar).not.toHaveBeenCalled();
  });

  it('acota TTL y tamaño: toda entrada expira y las grandes no se guardan', async () => {
    await cache.leer(opciones('ttl-e2e', 45), () => Promise.resolve({ ok: 1 }));
    const claves = await redis.getClient().keys('cache:v1:ttl-e2e:*');
    expect(claves).toHaveLength(1);
    const ttl = await redis.getClient().ttl(claves[0]);
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(45);

    await cache.leer(opciones('grande-e2e'), () =>
      Promise.resolve('x'.repeat(300 * 1024)),
    );
    expect(await redis.getClient().keys('cache:v1:grande-e2e:*')).toEqual([]);
  });

  it('con Redis inalcanzable lee de la base dentro del límite de tiempo', async () => {
    const aislado = new LecturasCacheService({
      getClient: () => ({
        mget: () => new Promise(() => undefined), // ni responde ni falla
        get: () => new Promise(() => undefined),
        set: () => new Promise(() => undefined),
        incr: () => new Promise(() => undefined),
      }),
    } as unknown as RedisService);
    const inicio = Date.now();
    expect(
      await aislado.leer(opciones('caido-e2e'), () => Promise.resolve('base')),
    ).toBe('base');
    expect(Date.now() - inicio).toBeLessThan(1500);
    expect(aislado.estadisticas().errores).toBe(1);
  });

  it('promoción confirmada en PostgreSQL con un relleno concurrente: tras el aviso se lee lo vigente', async () => {
    const nombre = `Aerolínea promoción ${Date.now()}`;
    const existe = async () =>
      (await db.orm.public.Aerolinea.where({ nombre }).all()).length > 0;
    await limpiar();

    let lectorEmpezo!: () => void;
    const empezo = new Promise<void>((r) => (lectorEmpezo = r));
    let seguir!: () => void;
    const pausa = new Promise<void>((r) => (seguir = r));
    const atrasado = cache.leer(opciones('promocion-real-e2e'), async () => {
      const vista = await existe(); // lee antes del commit
      lectorEmpezo();
      await pausa;
      return vista;
    });
    await empezo;

    let id = '';
    try {
      // Commit real, no rollback: la promoción queda visible para otras conexiones.
      await db.transaction(async (tx) => {
        id = (await tx.orm.public.Aerolinea.create({ nombre })).id;
      });
      await avisarCambio('metricas');
      seguir();
      expect(await atrasado).toBe(false); // su lectura nació antes del commit

      const siguiente = await cache.leer(
        opciones('promocion-real-e2e'),
        existe,
      );
      expect(siguiente).toBe(true);
      const cargar = jest.fn(() => Promise.resolve(false));
      expect(await cache.leer(opciones('promocion-real-e2e'), cargar)).toBe(
        true,
      );
      expect(cargar).not.toHaveBeenCalled();
    } finally {
      seguir();
      if (id) await db.orm.public.Aerolinea.where({ id }).delete();
    }
  });

  it('con Redis apagado de verdad (puerto sin servicio) lee de la base y no falla', async () => {
    const apagado = new RedisService({
      get: (clave: string, porDefecto?: unknown) =>
        clave === 'REDIS_HOST'
          ? '127.0.0.1'
          : clave === 'REDIS_PORT'
            ? 6399
            : porDefecto,
    } as unknown as ConfigService);
    const aislado = new LecturasCacheService(apagado);
    try {
      const inicio = Date.now();
      expect(
        await aislado.leer(opciones('apagado-e2e'), () =>
          Promise.resolve('base'),
        ),
      ).toBe('base');
      expect(Date.now() - inicio).toBeLessThan(4000);
    } finally {
      apagado.getClient().disconnect();
    }
  });

  it('opciones del mapa: sirve la caché hasta que una publicación confirmada avisa', async () => {
    const rollback = new Error('rollback caché');
    await expect(
      db.transaction(async (tx) => {
        const [origen, destino] = await Promise.all(
          ['Origen caché', 'Destino caché'].map((nombre) =>
            crearAeropuertoFixture(tx, {
              nombre,
              nombrePais: 'Prueba',
              latitud: 0,
              longitud: 0,
              ubicacion: ubicacionAeropuerto(0, 0),
            }),
          ),
        );
        const aerolinea = await tx.orm.public.Aerolinea.create({
          nombre: 'Aerolínea caché',
        });
        const ahora = new Date();
        const mes = new Date(
          Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth() - 1, 1),
        )
          .toISOString()
          .slice(0, 10);
        // Sustituye PrismaService por la transacción de la prueba para que el rollback aísle los datos.
        const prisma = {
          models: tx.orm.public,
          db: {
            sql: tx.sql,
            raw: tx.raw,
            orm: tx.orm,
            toSql: tx.toSql.bind(tx),
            query: tx.query.bind(tx),
          },
        } as unknown as PrismaService;
        const metricas = new OtpService(new OtpRepository(prisma), cache);
        await limpiar();

        const resumenAntes = await metricas.resumen();
        const antes = await metricas.opcionesMapa();
        expect(antes.aerolineas.map((a) => a.nombre)).not.toContain(
          'Aerolínea caché',
        );

        // Se publica una métrica y la lectura cacheada sigue vigente hasta el aviso.
        await tx.orm.public.MetricaRuta.create({
          origenId: origen.id,
          destinoId: destino.id,
          aerolineaId: aerolinea.id,
          periodo: mes,
          vuelosTotales: 3,
          vuelosPuntuales: 3,
          fuentes: ['BTS'],
          actualizadoEn: `${mes} 12:00:00`,
        });
        expect(
          (await metricas.opcionesMapa()).aerolineas.map((a) => a.nombre),
        ).not.toContain('Aerolínea caché');

        expect(await metricas.resumen()).toEqual(resumenAntes);

        await avisarCambio('metricas');
        expect(
          (await metricas.opcionesMapa()).aerolineas.map((a) => a.nombre),
        ).toContain('Aerolínea caché');
        expect(await metricas.resumen()).toMatchObject({
          periodo: mes.slice(0, 7),
          otp15: 100,
        });
        throw rollback;
      }),
    ).rejects.toBe(rollback);
  });

  it('rutas globales: solo la vista sin filtros se cachea, con variantes acotadas', async () => {
    const lecturas = {
      globales: jest.fn(() => Promise.resolve([])),
    };
    const metricas = {
      resolverPeriodo: jest.fn(() => Promise.resolve('2026-01')),
      leerPuntualidad: jest.fn(() =>
        Promise.resolve({
          periodo: null,
          aerolinea: null,
          deAerolineas: () => new Map(),
          de: () => ({}),
        }),
      ),
    } as unknown as OtpService;
    const rutas = { globales: lecturas.globales } as unknown as RutasService;
    const servicio = new LecturaMapaService(rutas, metricas, cache);
    await limpiar();

    const dto = { mode: 'global', limit: 50 } as Parameters<
      LecturaMapaService['globales']
    >[0];
    await servicio.globales(dto);
    await servicio.globales(dto);
    expect(lecturas.globales).toHaveBeenCalledTimes(1);

    const filtrado = { ...dto, aerolineaId: 'a' } as typeof dto;
    await servicio.globales(filtrado);
    await servicio.globales(filtrado);
    expect(lecturas.globales).toHaveBeenCalledTimes(3);

    // El filtro de riesgo y la fecha de viaje tampoco se cachean.
    for (const variante of [{ riesgoMaximo: 20 }, { fecha: '2027-03-15' }]) {
      const conVariante = { ...dto, ...variante } as typeof dto;
      await servicio.globales(conVariante);
      await servicio.globales(conVariante);
    }
    expect(lecturas.globales).toHaveBeenCalledTimes(7);
    expect(
      await redis.getClient().keys('cache:v1:rutas-globales:*'),
    ).toHaveLength(1);
  });
});
