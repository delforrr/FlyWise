import { OnWorkerEvent, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { conCorrelacion } from '../../common/logging/correlacion.js';
import { describirError } from '../../common/logging/sanitizar.js';

const describir = (job: Job) =>
  `${job.queueName}/${job.name} id=${job.id ?? '-'}`;

/** Base de los procesadores: ciclo de cada trabajo en el log y su correlación. */
export abstract class ProcesadorRegistrado extends WorkerHost {
  private readonly registroTrabajos = new Logger('ColaBullMQ');

  abstract procesar(job: Job, token?: string): Promise<unknown>;

  process(job: Job, token?: string): Promise<unknown> {
    return conCorrelacion(`job ${job?.id ?? '-'}`, () =>
      this.procesar(job, token),
    );
  }

  /** Los barridos periódicos van a DEBUG: corren cada pocos segundos. */
  private anotar(job: Job, mensaje: string) {
    this.registroTrabajos[job.repeatJobKey ? 'debug' : 'log'](mensaje);
  }

  @OnWorkerEvent('active')
  alIniciar(job: Job) {
    this.anotar(
      job,
      `Inicia ${describir(job)} (intento ${job.attemptsMade + 1})`,
    );
  }

  @OnWorkerEvent('completed')
  alCompletar(job: Job) {
    const duracion = (job.finishedOn ?? 0) - (job.processedOn ?? 0);
    this.anotar(job, `Completa ${describir(job)} en ${duracion} ms`);
  }

  @OnWorkerEvent('failed')
  alFallar(job: Job | undefined, error: Error) {
    if (!job)
      return this.registroTrabajos.error(
        `Trabajo perdido: ${describirError(error)}`,
      );
    const maximo = job.opts.attempts ?? 1;
    const mensaje = `Falla ${describir(job)} (intento ${job.attemptsMade}/${maximo}): ${describirError(error)}`;
    if (job.attemptsMade < maximo)
      return this.registroTrabajos.warn(`${mensaje}; se reintentará`);
    this.registroTrabajos.error(mensaje, error.stack);
  }

  @OnWorkerEvent('error')
  alErrar(error: Error) {
    this.registroTrabajos.error(`Error del worker: ${describirError(error)}`);
  }
}
