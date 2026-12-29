import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { UsuariosService } from '../src/acceso/usuarios/usuarios.service.js';
import { PrismaService } from '../src/infraestructura/postgres/prisma.service.js';
import { servicioFixture } from './helpers/esquema-fixture.js';

type Cuerpo<T> = { body: T };

// Monitoreo SSE y estadísticas: login real, JwtAuthGuard, RolesGuard, PostgreSQL y Redis.
describe('Monitoreo en vivo y estadísticas del sistema (HTTP de punta a punta)', () => {
  let app: INestApplication<App>;
  let url: string;
  const marca = randomUUID().slice(0, 8);
  const clave = 'contrasena-fixture';
  const tokens = { ADMIN: '', OPERATOR: '' };
  const ids: string[] = [];
  let usuarios: UsuariosService;
  let jwt: JwtService;
  const publicados: { ejecucion: string; publicacion: string }[] = [];

  beforeAll(async () => {
    process.env.DATABASE_URL = process.env.FLYWISE_TEST_DATABASE_URL;
    const { AppModule } = await import('../src/app.module.js');
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    await app.listen(0);
    const { port } = (app.getHttpServer() as Server).address() as AddressInfo;
    url = `http://127.0.0.1:${port}`;
    usuarios = module.get(UsuariosService);
    jwt = module.get(JwtService, { strict: false });
    for (const rol of ['ADMIN', 'OPERATOR'] as const) {
      const correo = `${rol.toLowerCase()}-mon-${marca}@example.test`;
      ids.push((await usuarios.crear({ correo, password: clave, rol })).id);
      const sesion = (await request(app.getHttpServer())
        .post('/autenticacion/iniciar-sesion')
        .send({ correo, password: clave })
        .expect(200)) as Cuerpo<{ accessToken: string }>;
      tokens[rol] = sesion.body.accessToken;
    }
  }, 30000);

  afterAll(async () => {
    try {
      const { models } = app.get(PrismaService);
      for (const { ejecucion, publicacion } of publicados) {
        await models.Publicacion.where({ id: publicacion }).delete();
        await models.Ejecucion.where({ id: ejecucion }).delete();
      }
      for (const id of ids) await models.Usuario.where({ id }).delete();
    } finally {
      await app?.close();
    }
  });

  async function leerFuente(proveedor: string) {
    const { body } = (await request(app.getHttpServer())
      .get('/administracion/estadisticas')
      .set('Authorization', `Bearer ${tokens.ADMIN}`)
      .expect(200)) as Cuerpo<{
      fuentes: {
        proveedor: string;
        registros: number;
        publicaciones: number;
        ultimoPeriodo: string | null;
        ultimaEjecucion: { ejecucionId: string; estado: string } | null;
      }[];
    }>;
    return body.fuentes.find((f) => f.proveedor === proveedor)!;
  }

  it('estadísticas: ADMIN las lee; anónimo recibe 401 y OPERATOR 403', async () => {
    const servidor = app.getHttpServer();
    await request(servidor).get('/administracion/estadisticas').expect(401);
    await request(servidor)
      .get('/administracion/estadisticas')
      .set('Authorization', `Bearer ${tokens.OPERATOR}`)
      .expect(403);
    const { body } = (await request(servidor)
      .get('/administracion/estadisticas')
      .set('Authorization', `Bearer ${tokens.ADMIN}`)
      .expect(200)) as Cuerpo<{
      totales: Record<string, number>;
      almacenamiento: {
        baseBytes: number;
        tablas: { tabla: string; bytes: number; filasEstimadas: number }[];
      };
      fuentes: { proveedor: string; registros: number }[];
      latencias: unknown[];
    }>;
    expect(Object.keys(body.totales).sort()).toEqual([
      'aerolineas',
      'aeropuertos',
      'metricasRuta',
      'paises',
      'rutas',
      'rutasConMetricaOtp',
      'vuelos',
    ]);
    for (const total of Object.values(body.totales))
      expect(total).toEqual(expect.any(Number));
    expect(body.fuentes.map((f) => f.proveedor)).toEqual([
      'BTS',
      'OAG',
      'ANAC_BRASIL',
      'ANAC',
      'EUROCONTROL',
      'OurAirports',
      'OpenFlights',
      'Personalizado',
    ]);
    expect(Array.isArray(body.latencias)).toBe(true);
    expect(body.almacenamiento.baseBytes).toBeGreaterThan(0);
    expect(body.almacenamiento.tablas.length).toBeGreaterThan(0);
    expect(body.almacenamiento.tablas.length).toBeLessThanOrEqual(8);
    const pesos = body.almacenamiento.tablas.map((t) => t.bytes);
    expect(pesos).toEqual([...pesos].sort((a, b) => b - a));
  });

  it('estadísticas: el aporte de una fuente sale de sus ejecuciones publicadas', async () => {
    const prisma = app.get(PrismaService);
    const servicioId = await servicioFixture(prisma.db, 'BTS');
    const antes = await leerFuente('BTS');
    const ejecucion = await prisma.models.Ejecucion.create({
      servicioId,
      estado: 'completed',
      periodo: '2099-01',
      filasTotales: 12,
      filasProcesadas: 12,
      filasInsertadas: 12,
      iniciadoEn: '2099-02-01 10:00:00',
      finalizadoEn: '2099-02-01 10:00:05',
    });
    const publicacion = await prisma.models.Publicacion.create({
      servicioId,
      periodo: '2099-01',
      ejecucionId: ejecucion.id,
    });
    publicados.push({ ejecucion: ejecucion.id, publicacion: publicacion.id });
    const despues = await leerFuente('BTS');
    expect(despues.registros).toBe(antes.registros + 12);
    expect(despues.publicaciones).toBe(antes.publicaciones + 1);
    expect(despues.ultimoPeriodo).toBe('2099-01');
    expect(despues.ultimaEjecucion).toMatchObject({
      ejecucionId: ejecucion.id,
      estado: 'completed',
    });
  });

  it('historial global: una fuente muy activa no esconde la última carga de otra', async () => {
    const prisma = app.get(PrismaService);
    const [rutas, oag] = await Promise.all([
      servicioFixture(prisma.db, 'rutas'),
      servicioFixture(prisma.db, 'OAG'),
    ]);
    const vieja = await prisma.models.Ejecucion.create({
      servicioId: rutas,
      estado: 'completed',
      creadoEn: '2000-01-01 00:00:00',
      iniciadoEn: '2000-01-01 00:00:00',
      finalizadoEn: '2000-01-01 00:00:01',
    });
    const creadas = [vieja.id];
    for (let i = 0; i < 21; i++) {
      const nueva = await prisma.models.Ejecucion.create({
        servicioId: oag,
        estado: 'completed',
        creadoEn: `2098-01-01 00:00:${String(i).padStart(2, '0')}`,
        iniciadoEn: '2098-01-01 00:00:00',
        finalizadoEn: '2098-01-01 00:01:00',
      });
      creadas.push(nueva.id);
    }
    try {
      const { body } = (await request(app.getHttpServer())
        .get('/etl/historial')
        .set('Authorization', `Bearer ${tokens.ADMIN}`)
        .expect(200)) as Cuerpo<{ id: string; servicioId: string }[]>;
      const ultimaRutas = body.find((job) => job.servicioId === rutas);
      expect(ultimaRutas?.id).toBeDefined();
      expect(body.filter((job) => job.servicioId === oag).length).toBe(20);
      const posiciones = body.map((job) => job.id);
      expect(posiciones.indexOf(ultimaRutas!.id)).toBeGreaterThan(
        posiciones.indexOf(creadas[21]),
      );
    } finally {
      for (const id of creadas)
        await prisma.models.Ejecucion.where({ id }).delete();
    }
  });

  it('OAG: el estado informa credencial, pausa y espera de cuota solo a ADMIN', async () => {
    const servidor = app.getHttpServer();
    await request(servidor).get('/administracion/oag/estado').expect(401);
    await request(servidor)
      .get('/administracion/oag/estado')
      .set('Authorization', `Bearer ${tokens.OPERATOR}`)
      .expect(403);
    const { body } = (await request(servidor)
      .get('/administracion/oag/estado')
      .set('Authorization', `Bearer ${tokens.ADMIN}`)
      .expect(200)) as Cuerpo<Record<string, unknown>>;
    expect(body).toEqual({
      credencial: expect.any(Boolean),
      pausado: expect.any(Boolean),
      parcial: false,
      esperaCuotaMs: expect.any(Number),
      intervaloLlamadasMs: expect.any(Number),
      ultimaCarga: null,
      ultimoPeriodo: null,
    });
  });

  it('latencias: registra muestras por ruta plantilla, no por URL con ids', async () => {
    const servidor = app.getHttpServer();
    const admin = { Authorization: `Bearer ${tokens.ADMIN}` };
    await request(servidor).get('/etl/historial').set(admin).expect(200);
    await request(servidor)
      .get(`/etl/procesos/${randomUUID()}/historial`)
      .set(admin);
    // El registro en Redis no bloquea la respuesta: se espera a que aparezca.
    let claves: string[] = [];
    for (let intento = 0; intento < 20 && claves.length < 2; intento++) {
      await new Promise((resolver) => setTimeout(resolver, 100));
      const { body } = (await request(servidor)
        .get('/administracion/estadisticas')
        .set(admin)) as Cuerpo<{
        latencias: {
          endpoint: string;
          muestras: number;
          p50: number;
          p95: number;
        }[];
      }>;
      claves = body.latencias.map((l) => l.endpoint);
    }
    expect(claves).toContain('GET /etl/historial');
    expect(claves).toContain('GET /etl/procesos/:id/historial');
    expect(claves.some((c) => /[0-9a-f]{8}-[0-9a-f]{4}/.test(c))).toBe(false);
  });

  it('stream SSE: rechaza sin token (401) y a OPERATOR (403)', async () => {
    expect((await fetch(`${url}/etl/monitoreo/stream`)).status).toBe(401);
    const operador = await fetch(`${url}/etl/monitoreo/stream`, {
      headers: { Authorization: `Bearer ${tokens.OPERATOR}` },
    });
    expect(operador.status).toBe(403);
  });

  it('stream SSE: ADMIN recibe una instantánea con colas y ejecuciones', async () => {
    const corte = new AbortController();
    const respuesta = await fetch(`${url}/etl/monitoreo/stream`, {
      headers: {
        Authorization: `Bearer ${tokens.ADMIN}`,
        Accept: 'text/event-stream',
      },
      signal: corte.signal,
    });
    expect(respuesta.status).toBe(200);
    expect(respuesta.headers.get('content-type')).toContain(
      'text/event-stream',
    );
    const lector = respuesta.body!.getReader();
    let texto = '';
    const decodificador = new TextDecoder();
    while (!texto.includes('\n\n')) {
      const { value, done } = await lector.read();
      if (done) break;
      texto += decodificador.decode(value);
    }
    corte.abort();
    expect(texto).toContain('event: instantanea');
    const dato = texto.split('\n').find((l) => l.startsWith('data: '))!;
    const instantanea = JSON.parse(dato.slice(6)) as {
      colas: {
        nombre: string;
        pausada: boolean;
        trabajos: Record<string, number>;
      }[];
      ejecuciones: unknown[];
    };
    expect(instantanea.colas.map((c) => c.nombre).sort()).toEqual([
      'actividad-queue',
      'anac-brasil-queue',
      'bts-queue',
      'etl-queue',
      'eurocontrol-queue',
      'oag-queue',
    ]);
    expect(Object.keys(instantanea.colas[0].trabajos).sort()).toEqual([
      'active',
      'completed',
      'delayed',
      'failed',
      'waiting',
    ]);
    expect(Array.isArray(instantanea.ejecuciones)).toBe(true);
  }, 15000);

  it('stream SSE: se cierra cuando vence el token de acceso', async () => {
    // Mismo token del login, re-firmado para vencer en dos segundos.
    const carga = jwt.decode<Record<string, unknown>>(tokens.ADMIN);
    delete carga.exp;
    delete carga.iat;
    const corto = jwt.sign(carga, { expiresIn: 2 });
    const inicio = Date.now();
    const respuesta = await fetch(`${url}/etl/monitoreo/stream`, {
      headers: {
        Authorization: `Bearer ${corto}`,
        Accept: 'text/event-stream',
      },
      signal: AbortSignal.timeout(10000),
    });
    expect(respuesta.status).toBe(200);
    const lector = respuesta.body!.getReader();
    while (!(await lector.read()).done);
    expect(Date.now() - inicio).toBeLessThan(5000);
  }, 15000);
});
