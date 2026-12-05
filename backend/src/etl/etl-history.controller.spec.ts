import { ServiciosOperacionesService } from './servicios-operaciones.service.js';
import type { Queue } from 'bullmq';
import type { ExecutionContext, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { mockCollection } from '../../test/helpers/prisma-mock.js';
import { JwtAuthGuard } from '../auth/auth.guard.js';
import { PrismaService } from '../infrastructure/postgres/prisma.service.js';
import { EtlHistoryController } from './etl-history.controller.js';
import { PipelineController } from './pipeline.controller.js';
import { PipelinesService } from './pipelines.service.js';

describe('API de historial ETL', () => {
  let app: INestApplication<App>;
  let rol: 'ADMIN' | 'OPERATOR' | undefined;

  beforeAll(async () => {
    const ejecuciones = mockCollection();
    ejecuciones.all.mockResolvedValue([
      {
        id: 'completed',
        mensajeError: 'error interno',
        iniciadoEn: '2026-09-01 00:00:00',
        finalizadoEn: '2026-09-01 00:00:02',
        servicio: { proveedor: 'OurAirports' },
      },
      { id: 'pending', iniciadoEn: null, finalizadoEn: null, servicio: null },
    ]);
    const module = await Test.createTestingModule({
      controllers: [EtlHistoryController, PipelineController],
      providers: [
        { provide: ServiciosOperacionesService, useValue: {} },
        {
          provide: PipelinesService,
          useValue: {
            getHistory: (id?: string) =>
              new PipelinesService(
                {
                  models: { Ejecucion: ejecuciones },
                } as unknown as PrismaService,
                {} as Queue,
              ).getHistory(id),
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
          proveedor: 'OurAirports',
          iniciadoEn: '2026-09-01T00:00:00.000Z',
          finalizadoEn: '2026-09-01T00:00:02.000Z',
          durationMs: 2000,
        },
        {
          id: 'pending',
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
