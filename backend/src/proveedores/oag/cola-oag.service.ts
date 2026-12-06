import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { opcionesTrabajo } from '../../infraestructura/colas/opciones-trabajo.js';
import {
  RETENCION_OAG,
  RETENCION_PERIODICA,
} from '../../infraestructura/redis/redis.config.js';
import {
  COLA_OAG,
  INTENTOS_OAG,
  PROGRAMADOR_RECUPERACION_OAG,
  TRABAJO_OAG,
  type TrabajoOag,
} from './cola-oag.js';

/** Cola de BullMQ de OAG: encolado de ejecuciones y programador de recuperación. */
@Injectable()
export class ColaOag {
  constructor(@InjectQueue(COLA_OAG) readonly queue: Queue<TrabajoOag>) {}

  async programar() {
    await this.queue.setGlobalConcurrency(1);
    await this.queue.upsertJobScheduler(
      PROGRAMADOR_RECUPERACION_OAG,
      { every: 5000 },
      { name: TRABAJO_OAG.recuperar, opts: RETENCION_PERIODICA },
    );
  }

  encolar(ejecucionId: string, intentos = INTENTOS_OAG) {
    return this.queue.add(
      TRABAJO_OAG.mes,
      { ejecucionId },
      {
        jobId: ejecucionId,
        ...opcionesTrabajo({
          intentos,
          retroceso: { type: 'oag' },
          retencion: RETENCION_OAG,
        }),
      },
    );
  }
}
