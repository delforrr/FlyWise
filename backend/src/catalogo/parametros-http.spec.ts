import type { INestApplication } from '@nestjs/common';
import { APP_PIPE } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { crearValidationPipe } from '../common/validacion/validation-pipe.js';
import { AerolineasController } from './aerolineas/aerolineas.controller.js';
import { AerolineasService } from './aerolineas/aerolineas.service.js';
import { AeropuertosController } from './aeropuertos/aeropuertos.controller.js';
import { AeropuertosService } from './aeropuertos/aeropuertos.service.js';
import { PaisesController } from './paises/paises.controller.js';
import { PaisesService } from './paises/paises.service.js';

describe('Parámetros de ruta del catálogo público', () => {
  let app: INestApplication<App>;
  const aeropuertos = { buscarPorCodigo: jest.fn().mockResolvedValue({}) };
  const aerolineas = { buscarPorCodigo: jest.fn().mockResolvedValue({}) };
  const paises = { buscarPorNombre: jest.fn().mockResolvedValue({}) };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [
        AeropuertosController,
        AerolineasController,
        PaisesController,
      ],
      providers: [
        { provide: AeropuertosService, useValue: aeropuertos },
        { provide: AerolineasService, useValue: aerolineas },
        { provide: PaisesService, useValue: paises },
        { provide: APP_PIPE, useFactory: crearValidationPipe },
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
  });
  afterAll(() => app.close());

  it('rechaza con 400 códigos y nombres mal formados sin llegar al servicio', async () => {
    await request(app.getHttpServer())
      .get('/aeropuertos/por-codigo/EZEIZA')
      .expect(400);
    await request(app.getHttpServer())
      .get('/aerolineas/por-codigo/A')
      .expect(400);
    await request(app.getHttpServer()).get('/paises/%3Cscript%3E').expect(400);
    expect(aeropuertos.buscarPorCodigo).not.toHaveBeenCalled();
    expect(aerolineas.buscarPorCodigo).not.toHaveBeenCalled();
    expect(paises.buscarPorNombre).not.toHaveBeenCalled();
  });

  it('entrega al servicio los parámetros válidos', async () => {
    await request(app.getHttpServer())
      .get('/aeropuertos/por-codigo/SAEZ')
      .expect(200);
    await request(app.getHttpServer())
      .get('/aerolineas/por-codigo/AR')
      .expect(200);
    await request(app.getHttpServer())
      .get("/paises/C%C3%B4te%20d'Ivoire")
      .expect(200);
    expect(aeropuertos.buscarPorCodigo).toHaveBeenCalledWith('SAEZ');
    expect(aerolineas.buscarPorCodigo).toHaveBeenCalledWith('AR');
    expect(paises.buscarPorNombre).toHaveBeenCalledWith("Côte d'Ivoire");
  });
});
