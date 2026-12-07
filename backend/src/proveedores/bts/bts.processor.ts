import { Processor } from '@nestjs/bullmq';
import { ProcesadorRegistrado } from '../../infraestructura/colas/procesador-registrado.js';
import { type Job } from 'bullmq';
import { ejecucionIdDe } from '../../ingesta/ejecuciones/trabajo.js';
import { esPeriodo } from '../../operaciones/dominio/periodos.js';
import { COLA_BTS, TRABAJO_BTS } from './bts.constants.js';
import { BtsService } from './bts.service.js';

@Processor(COLA_BTS, { concurrency: 1 })
export class BtsProcessor extends ProcesadorRegistrado {
  constructor(private readonly bts: BtsService) {
    super();
  }
  async procesar(job: Job<unknown>) {
    if (job.name === TRABAJO_BTS.recuperar) return this.bts.recuperar();
    const ejecucionId = ejecucionIdDe(job.data);
    const { periodo } = job.data as { periodo?: unknown };
    if (typeof periodo !== 'string' || !esPeriodo(periodo))
      throw new Error('El trabajo BTS no indica un mes válido');
    const quedanIntentos = job.attemptsMade + 1 < (job.opts.attempts ?? 1);
    return this.bts.importar(ejecucionId, periodo, undefined, quedanIntentos);
  }
}
