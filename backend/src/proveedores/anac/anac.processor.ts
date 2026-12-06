import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { ejecucionIdDe } from '../../ingesta/ejecuciones/trabajo.js';
import { mesCalendarioAnterior } from '../../operaciones/dominio/periodos.js';
import { COLA_ANAC, TRABAJO_ANAC } from './anac.constants.js';
import { AnacService } from './anac.service.js';

@Processor(COLA_ANAC, { concurrency: 1 })
export class AnacProcessor extends WorkerHost {
  constructor(private readonly service: AnacService) {
    super();
  }

  async process(job: Job<unknown>) {
    if (job.name === TRABAJO_ANAC.mensual)
      return this.service.ejecutar(
        mesCalendarioAnterior('UTC'),
        undefined,
        true,
      );
    return this.service.procesarEjecucion(
      ejecucionIdDe(job.data),
      job.attemptsStarted || job.attemptsMade + 1,
    );
  }
}
