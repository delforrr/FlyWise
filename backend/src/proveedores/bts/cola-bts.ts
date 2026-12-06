import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { opcionesTrabajo } from '../../infraestructura/colas/opciones-trabajo.js';
import { RETENCION_PERIODICA } from '../../infraestructura/redis/redis.config.js';
import {
  COLA_BTS,
  INTENTOS_BTS,
  PROGRAMADOR_LEGADO_BTS,
  PROGRAMADOR_RECUPERACION_BTS,
  TRABAJO_BTS,
} from './bts.constants.js';

/** Cola de BullMQ de BTS: encolado de meses y programador de recuperación. */
@Injectable()
export class ColaBts {
  constructor(@InjectQueue(COLA_BTS) readonly queue: Queue) {}

  async programar() {
    await this.queue.setGlobalConcurrency(1);
    await this.queue.upsertJobScheduler(
      PROGRAMADOR_RECUPERACION_BTS,
      { every: 5000 },
      { name: TRABAJO_BTS.recuperar, opts: RETENCION_PERIODICA },
    );
    // La programación de BTS vive en Servicios; se retira el cron mensual legado si quedó en Redis.
    await this.queue.removeJobScheduler(PROGRAMADOR_LEGADO_BTS);
  }

  encolar(ejecucionId: string, periodo: string, intentos = INTENTOS_BTS) {
    return this.queue.add(
      TRABAJO_BTS.mes,
      { ejecucionId, periodo },
      { jobId: ejecucionId, ...opcionesTrabajo({ intentos }) },
    );
  }
}
