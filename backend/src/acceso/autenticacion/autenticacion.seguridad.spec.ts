import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import {
  LIMITE_INTENTOS,
  limiteAutenticacion,
} from './limite-autenticacion.js';
import { AutenticacionController } from './autenticacion.controller.js';
import { SesionesRefrescoService } from './sesiones-refresco.service.js';
import { AutenticacionService } from './autenticacion.service.js';
import { JwtStrategy } from './estrategias/jwt.strategy.js';
import { LocalStrategy } from './estrategias/local.strategy.js';
import { UsuariosController } from '../usuarios/usuarios.controller.js';
import { UsuariosService } from '../usuarios/usuarios.service.js';
import { RedisService } from '../../infraestructura/redis/redis.service.js';

describe('Authentication and user permissions (HTTP)', () => {
  let app: INestApplication<App>;
  let auth: AutenticacionService;
  let jwt: JwtService;
  const operator = {
    id: 'operator',
    correo: 'operator@example.test',
    rol: 'OPERATOR' as const,
  };
  const admin = {
    id: 'admin',
    correo: 'admin@example.test',
    rol: 'ADMIN' as const,
  };
  const usuarios = {
    buscarPorId: jest.fn((id: string) =>
      Promise.resolve(id === 'admin' ? admin : operator),
    ),
    listar: jest.fn().mockResolvedValue([]),
    crear: jest.fn().mockResolvedValue(operator),
    actualizar: jest.fn(),
    eliminar: jest.fn(),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [
        limiteAutenticacion(),
        PassportModule,
        JwtModule.register({ secret: 'test-only-secret' }),
      ],
      controllers: [AutenticacionController, UsuariosController],
      providers: [
        AutenticacionService,
        {
          provide: SesionesRefrescoService,
          useValue: {
            revoke: jest.fn(),
            crear: jest.fn().mockResolvedValue({
              sessionId: 'test-session',
              refreshToken: 'refresh',
              remember: false,
              expiresAt: Date.now() + 60000,
            }),
          },
        },
        LocalStrategy,
        JwtStrategy,
        {
          provide: ConfigService,
          useValue: new ConfigService({ JWT_SECRET: 'test-only-secret' }),
        },
        { provide: UsuariosService, useValue: usuarios },
        {
          provide: RedisService,
          useValue: { get: jest.fn().mockResolvedValue(null) },
        },
      ],
    }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    auth = module.get(AutenticacionService);
    jwt = module.get(JwtService);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('no expone un registro público de cuentas', async () => {
    await request(app.getHttpServer())
      .post('/autenticacion/registrar')
      .send({
        correo: 'attacker@example.test',
        password: 'password123',
        rol: 'ADMIN',
      })
      .expect(404);
    expect(usuarios.crear).not.toHaveBeenCalled();
  });

  it.each(['get', 'post', 'patch', 'delete'] as const)(
    'exige autenticación para gestionar usuarios: %s',
    async (method) => {
      const url =
        method === 'patch' || method === 'delete'
          ? '/usuarios/00000000-0000-4000-8000-000000000001'
          : '/usuarios';
      await request(app.getHttpServer())[method](url).send({}).expect(401);
    },
  );

  it('rechaza con 403 que un operador consulte usuarios', async () => {
    await request(app.getHttpServer())
      .get('/usuarios')
      .set(
        'Authorization',
        `Bearer ${jwt.sign({ sub: operator.id, ...operator }, { audience: 'access' })}`,
      )
      .expect(403);
    expect(usuarios.listar).not.toHaveBeenCalled();
  });

  it('lets an administrator list usuarios', async () => {
    await request(app.getHttpServer())
      .get('/usuarios')
      .set(
        'Authorization',
        `Bearer ${jwt.sign({ sub: admin.id, ...admin }, { audience: 'access' })}`,
      )
      .expect(200, []);
  });

  it('validates login input before asking Passport to authenticate', async () => {
    const validate = jest
      .spyOn(auth, 'validarUsuario')
      .mockResolvedValue(operator);
    try {
      await request(app.getHttpServer())
        .post('/autenticacion/iniciar-sesion')
        .send({ correo: { invalid: true }, password: ['password123'] })
        .expect(400);
      expect(validate).not.toHaveBeenCalled();
      await request(app.getHttpServer())
        .post('/autenticacion/iniciar-sesion')
        .send({ username: ' OPERATOR@example.test ', password: 'password123' })
        .expect(200);
      expect(validate).toHaveBeenCalledWith(operator.correo, 'password123');
      await request(app.getHttpServer())
        .post('/autenticacion/iniciar-sesion')
        .send({
          correo: operator.correo,
          password: 'password123',
          unknown: true,
        })
        .expect(400);
    } finally {
      validate.mockRestore();
    }
  });

  // Va última: agota el cupo de la ruta para el resto de las pruebas de esta app.
  it('responde 429 cuando se superan los intentos de inicio de sesión', async () => {
    const intento = () =>
      request(app.getHttpServer())
        .post('/autenticacion/iniciar-sesion')
        .send({ correo: 'nadie@example.test', password: 'incorrecta' });
    const restantes = LIMITE_INTENTOS - 3; // los tres intentos de la prueba anterior
    // Hasta el límite la petición llega a la validación (sea cual sea su resultado).
    for (let i = 0; i < restantes; i++)
      expect((await intento()).status).not.toBe(429);
    await intento().expect(429);
  });
});
