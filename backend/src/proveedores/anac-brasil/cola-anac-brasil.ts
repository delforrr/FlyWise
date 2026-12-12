import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { opcionesTrabajo } from '../../infraestructura/colas/opciones-trabajo.js';
import { RETENCION_PERIODICA } from '../../infraestructura/redis/redis.config.js';
import {
  COLA_ANAC_BRASIL,
  INTENTOS_ANAC_BRASIL,
  PROGRAMADOR_RECUPERACION_ANAC_BRASIL,
  TRABAJO_ANAC_BRASIL,
} from './anac-brasil.constants.js';

/** Cola de BullMQ de ANAC Brasil: encolado de meses y barrido de recuperación. */
@Injectable()
export class ColaAnacBrasil {
  constructor(@InjectQueue(COLA_ANAC_BRASIL) readonly queue: Queue) {}

  async programar() {
    await this.queue.setGlobalConcurrency(1);
    await this.queue.upsertJobScheduler(
      PROGRAMADOR_RECUPERACION_ANAC_BRASIL,
      { every: 5000 },
      { name: TRABAJO_ANAC_BRASIL.recuperar, opts: RETENCION_PERIODICA },
    );
  }

  encolar(
    ejecucionId: string,
    periodo: string,
    intentos = INTENTOS_ANAC_BRASIL,
  ) {
    return this.queue.add(
      TRABAJO_ANAC_BRASIL.mes,
      { ejecucionId, periodo },
      { jobId: ejecucionId, ...opcionesTrabajo({ intentos }) },
    );
  }
}
