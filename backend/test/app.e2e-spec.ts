import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';

describe('Aplicación completa (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('/health (GET) sends the response without setting headers twice', async () => {
    const response = await request(app.getHttpServer())
      .get('/salud')
      .expect(200);
    expect(response.body).toEqual(
      expect.objectContaining({
        estado: 'ok',
        services: { database: 'up', redis: 'up' },
      }),
    );
  });

  it('aplica el pipe y el filtro globales sin configurarlos en la prueba', async () => {
    const response = await request(app.getHttpServer())
      .get('/aerolineas?ajeno=1')
      .expect(400);
    expect(response.body).toHaveProperty('errores.ajeno');
  });

  it('mide el tiempo de respuesta', async () => {
    const response = await request(app.getHttpServer()).get('/aerolineas');
    expect(response.headers).toHaveProperty('x-response-time');
  });

  afterAll(async () => {
    await app.close();
  });
});
