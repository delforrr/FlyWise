import { Processor } from '@nestjs/bullmq';
import { ProcesadorRegistrado } from '../../infraestructura/colas/procesador-registrado.js';
import { Job } from 'bullmq';
import { type BeforeApplicationShutdown } from '@nestjs/common';
import { RegistroEjecutores } from './registro-ejecutores.js';
import { ejecucionIdDe } from '../ejecuciones/trabajo.js';
import type { DisparoServicio } from '../servicios/programacion-servicio.js';
import { COLA_PROCESOS, TRABAJO_PROCESO } from './procesos.constants.js';
import { ProcesosService } from './procesos.service.js';
import { ServiciosOperacionesService } from './servicios-operaciones.service.js';

interface TrabajoProceso {
  jobId?: string;
  dataset?: string;
  intentoBase?: number;
  pipelineId?: string;
  plan?: Omit<DisparoServicio, 'id'>;
  operaciones?: boolean;
}

@Processor(COLA_PROCESOS, { concurrency: 1 })
export class ProcesosProcessor
  extends ProcesadorRegistrado
  implements BeforeApplicationShutdown
{
  constructor(
    private readonly procesos: ProcesosService,
    private readonly operaciones: ServiciosOperacionesService,
    private readonly ejecutores: RegistroEjecutores,
  ) {
    super();
  }

  async beforeApplicationShutdown() {
    await this.worker.close();
  }

  async procesar(job: Job<TrabajoProceso>) {
    if (job.name === TRABAJO_PROCESO.recuperar)
      return this.procesos.recuperar();
    if (job.name === TRABAJO_PROCESO.disparoProgramado)
      return this.dispararProgramado(job);
    const { dataset, intentoBase } = job.data;
    return this.ejecutores.catalogo().procesar({
      ejecucionId: ejecucionIdDe(job.data, 'jobId'),
      dataset: typeof dataset === 'string' ? dataset : '',
      intentoBase: typeof intentoBase === 'number' ? intentoBase : 0,
      intentoEnCola: job.attemptsStarted || job.attemptsMade + 1,
      maximo: job.opts?.attempts ?? 1,
    });
  }

  private dispararProgramado(job: Job<TrabajoProceso>) {
    const { pipelineId, plan, operaciones } = job.data;
    if (!pipelineId || !plan || !job.id) return;
    const disparo = { ...plan, id: job.id };
    return operaciones
      ? this.operaciones.ejecutar(pipelineId, undefined, [], { disparo })
      : this.procesos.ejecutar(pipelineId, undefined, disparo);
  }
}
