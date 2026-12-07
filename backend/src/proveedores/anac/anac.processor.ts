import { Processor } from '@nestjs/bullmq';
import { ProcesadorRegistrado } from '../../infraestructura/colas/procesador-registrado.js';
import type { Job } from 'bullmq';
import { ejecucionIdDe } from '../../ingesta/ejecuciones/trabajo.js';
import { mesCalendarioAnterior } from '../../operaciones/dominio/periodos.js';
import { COLA_ANAC, TRABAJO_ANAC } from './anac.constants.js';
import { AnacService } from './anac.service.js';

@Processor(COLA_ANAC, { concurrency: 1 })
export class AnacProcessor extends ProcesadorRegistrado {
  constructor(private readonly service: AnacService) {
    super();
  }

  async procesar(job: Job<unknown>) {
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
