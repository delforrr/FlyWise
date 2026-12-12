import { ServiciosOperacionesService } from './servicios-operaciones.service.js';
import type { ExecutionContext, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { mockCollection } from '../../../test/helpers/prisma-mock.js';
import { JwtAuthGuard } from '../../common/seguridad/jwt-auth.guard.js';
import type { EjecucionesRepository } from '../ejecuciones/ejecuciones.repository.js';
import type { HistorialEjecucionesRepository } from '../ejecuciones/historial-ejecuciones.repository.js';
import { HistorialController } from './historial.controller.js';
import { ProcesosController } from './procesos.controller.js';
import { HistorialProcesos } from './historial-procesos.service.js';
import { ProcesosService } from './procesos.service.js';
import { ProximasEjecuciones } from './proximas-ejecuciones.js';
import type { ServiciosRepository } from './servicios.repository.js';

describe('API de historial ETL', () => {
  let app: INestApplication<App>;
  let rol: 'ADMIN' | 'OPERATOR' | undefined;

  beforeAll(async () => {
    const ejecuciones = mockCollection();
    ejecuciones.all.mockResolvedValue([
      {
        id: 'completed',
        mensajeError: 'error interno',
        filasProcesadas: 50,
        filasDescartadas: 0,
        filasExcluidas: 0,
        filasTotales: 200,
        iniciadoEn: '2026-09-01 00:00:00',
        finalizadoEn: '2026-09-01 00:00:02',
        servicio: { proveedor: 'OurAirports' },
      },
      {
        id: 'pending',
        filasProcesadas: 0,
        filasDescartadas: 0,
        filasExcluidas: 0,
        filasTotales: 0,
        iniciadoEn: null,
        finalizadoEn: null,
        servicio: null,
      },
    ]);
    const module = await Test.createTestingModule({
      controllers: [HistorialController, ProcesosController],
      providers: [
        { provide: ServiciosOperacionesService, useValue: {} },
        { provide: ProcesosService, useValue: {} },
        { provide: ProximasEjecuciones, useValue: {} },
        {
          provide: HistorialProcesos,
          useValue: {
            historial: (id?: string) =>
              new HistorialProcesos(
                {} as EjecucionesRepository,
                {
                  recientesConProveedor: () => ejecuciones.all() as unknown,
                } as unknown as HistorialEjecucionesRepository,
                {} as ServiciosRepository,
              ).historial(id),
          },
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context: ExecutionContext) {
          context.switchToHttp().getRequest<{ user?: object }>().user = rol
            ? { id: 'actor', rol }
            : undefined;
          return true;
        },
      })
      .compile();
    app = module.createNestApplication();
    await app.init();
  });

  afterAll(() => app.close());

  it('muestra el historial y su detalle solo a ADMIN', async () => {
    rol = 'ADMIN';
    await request(app.getHttpServer())
      .get('/etl/historial')
      .expect(200, [
        {
          id: 'completed',
          mensajeError: 'error interno',
          filasProcesadas: 50,
          filasDescartadas: 0,
          filasExcluidas: 0,
          filasTotales: 200,
          progresoPercent: 25,
          conAdvertencias: false,
          tasaExitoPercent: 100,
          proveedor: 'OurAirports',
          iniciadoEn: '2026-09-01T00:00:00.000Z',
          finalizadoEn: '2026-09-01T00:00:02.000Z',
          durationMs: 2000,
        },
        {
          id: 'pending',
          filasProcesadas: 0,
          filasDescartadas: 0,
          filasExcluidas: 0,
          filasTotales: 0,
          progresoPercent: null,
          conAdvertencias: false,
          tasaExitoPercent: null,
          proveedor: null,
          iniciadoEn: null,
          finalizadoEn: null,
          durationMs: null,
        },
      ]);
    rol = 'OPERATOR';
    await request(app.getHttpServer()).get('/etl/historial').expect(403);
    await request(app.getHttpServer()).get('/etl/procesos').expect(403);
    rol = undefined;
    await request(app.getHttpServer()).get('/etl/historial').expect(403);
  });

  it('retira la ejecución local y el estado de la cola anterior', async () => {
    rol = 'ADMIN';
    await request(app.getHttpServer()).post('/etl/iniciar/all').expect(404);
    await request(app.getHttpServer()).get('/etl/estado').expect(404);
  });
});
