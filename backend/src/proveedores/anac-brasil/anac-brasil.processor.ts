import { Processor } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { ProcesadorRegistrado } from '../../infraestructura/colas/procesador-registrado.js';
import { ejecucionIdDe } from '../../ingesta/ejecuciones/trabajo.js';
import { esPeriodo } from '../../operaciones/dominio/periodos.js';
import {
  COLA_ANAC_BRASIL,
  TRABAJO_ANAC_BRASIL,
} from './anac-brasil.constants.js';
import { ProcesarVra } from './procesar-vra.service.js';
import { RecuperacionAnacBrasil } from './recuperacion-anac-brasil.service.js';

@Processor(COLA_ANAC_BRASIL, { concurrency: 1 })
export class AnacBrasilProcessor extends ProcesadorRegistrado {
  constructor(
    private readonly importador: ProcesarVra,
    private readonly recuperacion: RecuperacionAnacBrasil,
  ) {
    super();
  }

  async procesar(job: Job<unknown>) {
    if (job.name === TRABAJO_ANAC_BRASIL.recuperar)
      return this.recuperacion.recuperar();
    const ejecucionId = ejecucionIdDe(job.data);
    const { periodo } = job.data as { periodo?: unknown };
    if (typeof periodo !== 'string' || !esPeriodo(periodo))
      throw new Error('El trabajo de ANAC Brasil no indica un mes válido');
    const quedanIntentos = job.attemptsMade + 1 < (job.opts.attempts ?? 1);
    return this.importador.importar(ejecucionId, periodo, quedanIntentos);
  }
}
