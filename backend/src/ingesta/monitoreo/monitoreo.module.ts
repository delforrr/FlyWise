import { BullModule, getQueueToken } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { NOMBRES_COLAS } from '../../infraestructura/colas/nombres-colas.js';
import { LatenciasRedis } from '../../infraestructura/redis/latencias-redis.js';
import { EjecucionesModule } from '../ejecuciones/ejecuciones.module.js';
import { ColasBullmq } from './colas-bullmq.js';
import { EstadisticasController } from './estadisticas.controller.js';
import { EstadisticasRepository } from './estadisticas.repository.js';
import {
  EstadisticasService,
  LECTURA_LATENCIAS,
} from './estadisticas.service.js';
import { LECTURA_COLAS } from './lectura-colas.js';
import { MonitoreoController } from './monitoreo.controller.js';
import { MonitoreoService } from './monitoreo.service.js';

const colas = Object.values(NOMBRES_COLAS);

/** Monitoreo en vivo (SSE) y métricas del sistema; lee Redis y la base, no ejecuta trabajos. */
@Module({
  imports: [
    EjecucionesModule,
    ...colas.map((name) => BullModule.registerQueue({ name })),
  ],
  controllers: [MonitoreoController, EstadisticasController],
  providers: [
    MonitoreoService,
    EstadisticasService,
    EstadisticasRepository,
    {
      provide: LECTURA_COLAS,
      inject: colas.map(getQueueToken),
      useFactory: (...queues: Queue[]) => new ColasBullmq(queues),
    },
    { provide: LECTURA_LATENCIAS, useExisting: LatenciasRedis },
  ],
  exports: [LECTURA_COLAS],
})
export class MonitoreoModule {}
