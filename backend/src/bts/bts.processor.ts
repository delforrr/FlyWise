import { Processor, WorkerHost } from '@nestjs/bullmq';
import { ConflictException, Logger } from '@nestjs/common';
import { type Job } from 'bullmq';
import { BtsService } from './bts.service.js';
import {
  DisparoOmitido,
  mesCalendarioAnterior,
} from '../ingestion/infrastructure/programacion-servicio.js';

@Processor('bts-queue', { concurrency: 1 })
export class BtsProcessor extends WorkerHost {
  constructor(private readonly bts: BtsService) {
    super();
  }
  async process(
    job: Job<{ ejecucionId?: string; periodo?: string; cron?: string }>,
  ) {
    if (job.name === 'recuperar') return this.bts.recuperar();
    if (job.name === 'programada') {
      if (!job.id || !job.data.cron) return;
      try {
        return await this.bts.ejecutar(
          mesCalendarioAnterior('UTC'),
          undefined,
          false,
          [],
          undefined,
          {
            id: `bts:${job.id}`,
            expresionCron: job.data.cron,
            zonaHoraria: 'UTC',
          },
        );
      } catch (error) {
        if (error instanceof DisparoOmitido) return;
        if (!(error instanceof ConflictException)) throw error;
        new Logger(BtsProcessor.name).warn(error.getResponse());
        return;
      }
    }
    if (!job.data.ejecucionId || !job.data.periodo)
      throw new Error('Falta ejecución o mes BTS');
    const quedanIntentos = job.attemptsMade + 1 < (job.opts.attempts ?? 1);
    return this.bts.importar(
      job.data.ejecucionId,
      job.data.periodo,
      undefined,
      quedanIntentos,
    );
  }
}
