import { Processor } from '@nestjs/bullmq';
import { ProcesadorRegistrado } from '../colas/procesador-registrado.js';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { COLA_CALENTAMIENTO } from './calentamiento-cache.js';
import type { TrabajoCalentamiento } from './cola-calentamiento.js';
import { LecturasCacheService } from './lecturas-cache.service.js';
import { OrquestadorCalentamiento } from './orquestador-calentamiento.js';

@Processor(COLA_CALENTAMIENTO, { concurrency: 1 })
export class CalentamientoProcessor extends ProcesadorRegistrado {
  private readonly logger = new Logger(CalentamientoProcessor.name);

  constructor(
    private readonly orquestador: OrquestadorCalentamiento,
    private readonly cache: LecturasCacheService,
  ) {
    super();
  }

  async procesar(job: Job<TrabajoCalentamiento>) {
    const { dominio, generacion } = job.data;
    // Una invalidación posterior ya encoló su propio calentamiento: este calcularía lo mismo.
    if ((await this.cache.generacion(dominio)) > generacion) {
      this.logger.log(`Calentamiento de ${dominio}@${generacion} sustituido`);
      return { omitido: true };
    }
    return this.orquestador.calentar();
  }
}
