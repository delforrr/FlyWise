import { Processor, WorkerHost } from '@nestjs/bullmq';
import { type Job } from 'bullmq';
import { BtsService } from './bts.service.js';

@Processor('bts-queue', { concurrency: 1 })
export class BtsProcessor extends WorkerHost {
  constructor(private readonly bts: BtsService) {
    super();
  }
  async process(job: Job<{ ejecucionId?: string; periodo?: string }>) {
    if (job.name === 'recuperar') return this.bts.recuperar();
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
