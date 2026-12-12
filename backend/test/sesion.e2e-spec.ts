import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { opcionesJwt } from '../src/acceso/autenticacion/opciones-jwt.js';
import { ConfigService } from '@nestjs/config';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { limiteAutenticacion } from '../src/acceso/autenticacion/limite-autenticacion.js';
import { AutenticacionController } from '../src/acceso/autenticacion/autenticacion.controller.js';
import { AutenticacionService } from '../src/acceso/autenticacion/autenticacion.service.js';
import { SesionesRefrescoService } from '../src/acceso/autenticacion/sesiones-refresco.service.js';
import { LocalStrategy } from '../src/acceso/autenticacion/estrategias/local.strategy.js';
import { JwtStrategy } from '../src/acceso/autenticacion/estrategias/jwt.strategy.js';
import { RedisService } from '../src/infraestructura/redis/redis.service.js';
import { UsuariosService } from '../src/acceso/usuarios/usuarios.service.js';

const profile = {
  id: 'd3b07384-d113-4a69-8d7b-9907f7b3b9b9',
  correo: 'session-test@flywise.example',
  rol: 'ADMIN',
};

describe('sesión HTTP completa', () => {
  let app: INestApplication<Server>;
  let server: Server;
  let jwt: JwtService;
  let redis: RedisService;
  const sessions: string[] = [];
  const headers = { 'X-FlyWise-Session': '1', Origin: 'http://localhost:3000' };

  beforeAll(async () => {
    const hashContrasena = await bcrypt.hash('Password123!', 10);
    const module = await Test.createTestingModule({
      imports: [
        limiteAutenticacion(),
        JwtModule.register(
          opcionesJwt(
            new ConfigService({ JWT_SECRET: 'test-only-http-secret' }),
          ),
        ),
      ],
      controllers: [AutenticacionController],
      providers: [
        AutenticacionService,
        SesionesRefrescoService,
        RedisService,
        LocalStrategy,
        JwtStrategy,
        {
          provide: ConfigService,
          // El Redis aislado de las e2e (docker-compose.test.yml), nunca el de desarrollo.
          useValue: new ConfigService({
            JWT_SECRET: 'test-only-http-secret',
            NODE_ENV: 'test',
            REDIS_HOST: process.env.REDIS_HOST ?? 'localhost',
            REDIS_PORT: process.env.REDIS_PORT ?? '6379',
          }),
        },
        {
          provide: UsuariosService,
          useValue: {
            buscarPorCorreo: (correo: string) =>
              Promise.resolve(
                correo === profile.correo
                  ? {
                      ...profile,
                      hashContrasena,
                      creadoEn: '2026-10-24 00:00:00',
                    }
                  : null,
              ),
            buscarPorId: () => Promise.resolve(profile),
          },
        },
      ],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    server = app.getHttpServer();
    jwt = app.get(JwtService);
    redis = app.get(RedisService);
  });
  afterEach(async () => {
    if (sessions.length)
      await redis
        .getClient()
        .del(...sessions.splice(0).map((id) => `refresh:${id}`));
  });
  afterAll(async () => {
    await app.close();
  });

  async function login(remember = true) {
    const result = await request(server)
      .post('/api/autenticacion/iniciar-sesion')
      .set(headers)
      .send({ correo: profile.correo, password: 'Password123!', remember })
      .expect(200);
    const body = result.body as { accessToken: string };
    sessions.push(jwt.verify<{ sid: string }>(body.accessToken).sid);
    return { ...result, body };
  }

  it('login → validación SSR → rotación → logout rechaza todos los tokens anteriores', async () => {
    const first = await login();
    const cookie = first.headers['set-cookie'][0].split(';')[0];
    expect(first.headers['set-cookie'][0]).toMatch(/HttpOnly/);
    expect(first.headers['set-cookie'][0]).toMatch(/Max-Age=/);
    const access = jwt.verify<{ sid: string; exp: number; iat: number }>(
      first.body.accessToken,
      { audience: 'access' },
    );
    expect(access.exp - access.iat).toBe(900);
    expect(first.body).not.toHaveProperty('refreshToken');
    const ssr = await request(server)
      .get('/api/autenticacion/sesion')
      .set(headers)
      .set('Cookie', cookie)
      .expect(200);
    expect((ssr.body as { id: string }).id).toBe(profile.id);
    expect(ssr.body).not.toHaveProperty('accessToken');
    expect(ssr.headers['set-cookie']).toBeUndefined();
    const next = await request(server)
      .post('/api/autenticacion/renovar')
      .set(headers)
      .set('Cookie', cookie)
      .expect(200);
    const nextCookie = next.headers['set-cookie'][0].split(';')[0];
    const nextToken = (next.body as { accessToken: string }).accessToken;
    expect(nextCookie).not.toBe(cookie);
    await request(server)
      .get('/api/autenticacion/perfil')
      .auth(nextToken, { type: 'bearer' })
      .expect(200);
    // Un refresh token nunca debe servir como JWT de acceso.
    await request(server)
      .get('/api/autenticacion/perfil')
      .auth(nextCookie.split('=')[1], { type: 'bearer' })
      .expect(401);
    const expired = jwt.sign(
      { sub: profile.id, sid: access.sid },
      { audience: 'access', expiresIn: -1 },
    );
    const logout = await request(server)
      .post('/api/autenticacion/cerrar-sesion')
      .set(headers)
      .set('Cookie', nextCookie)
      .auth(expired, { type: 'bearer' })
      .expect(200);
    expect(logout.headers['set-cookie'][0]).toContain('refresh_token=;');
    await request(server)
      .post('/api/autenticacion/renovar')
      .set(headers)
      .set('Cookie', nextCookie)
      .expect(401);
    await request(server)
      .get('/api/autenticacion/perfil')
      .auth(first.body.accessToken, { type: 'bearer' })
      .expect(401);
    await request(server)
      .get('/api/autenticacion/perfil')
      .auth(nextToken, { type: 'bearer' })
      .expect(401);
  });

  it('sin remember usa cookie de sesión; replay revoca la familia', async () => {
    const first = await login(false);
    expect(first.headers['set-cookie'][0]).not.toMatch(/Max-Age=|Expires=/);
    const cookie = first.headers['set-cookie'][0].split(';')[0];
    const next = await request(server)
      .post('/api/autenticacion/renovar')
      .set(headers)
      .set('Cookie', cookie)
      .expect(200);
    const nextToken = (next.body as { accessToken: string }).accessToken;
    await request(server)
      .post('/api/autenticacion/renovar')
      .set(headers)
      .set('Cookie', cookie)
      .expect(401);
    await request(server)
      .get('/api/autenticacion/perfil')
      .auth(nextToken, { type: 'bearer' })
      .expect(401);
  });

  it('rechaza credenciales incorrectas, remember inválido, origen externo y falta de cookie', async () => {
    await request(server)
      .post('/api/autenticacion/iniciar-sesion')
      .set(headers)
      .send({
        correo: profile.correo,
        password: 'wrong-password',
        remember: true,
      })
      .expect(401);
    await request(server)
      .post('/api/autenticacion/iniciar-sesion')
      .set(headers)
      .send({
        correo: profile.correo,
        password: 'Password123!',
        remember: 'false',
      })
      .expect(400);
    await request(server)
      .post('/api/autenticacion/iniciar-sesion')
      .set({ ...headers, Origin: 'https://attacker.example' })
      .send({ correo: profile.correo, password: 'Password123!' })
      .expect(403);
    await request(server)
      .post('/api/autenticacion/renovar')
      .set(headers)
      .expect(401);
    await request(server).post('/api/autenticacion/renovar').expect(403);
  });
});
