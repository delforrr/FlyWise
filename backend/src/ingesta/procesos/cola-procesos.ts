import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { opcionesTrabajo } from '../../infraestructura/colas/opciones-trabajo.js';
import { RETENCION_PERIODICA } from '../../infraestructura/redis/redis.config.js';
import type { PipelineConfiguration } from '../aplicacion/configuracion-proceso.js';
import type { CatalogTarget } from './dto/proceso.dto.js';
import {
  COLA_PROCESOS,
  PROGRAMADOR_RECUPERACION_CATALOGOS,
  TRABAJO_PROCESO,
} from './procesos.constants.js';

/** Cola de procesos: encolado de catálogos y programador de recuperación. */
@Injectable()
export class ColaProcesos {
  constructor(@InjectQueue(COLA_PROCESOS) readonly queue: Queue) {}

  async programar() {
    await this.queue.setGlobalConcurrency(1);
    await this.queue.upsertJobScheduler(
      PROGRAMADOR_RECUPERACION_CATALOGOS,
      { every: 15000 },
      { name: TRABAJO_PROCESO.recuperar, opts: RETENCION_PERIODICA },
    );
  }

  encolarCatalogo(
    id: string,
    dataset: CatalogTarget,
    config: PipelineConfiguration,
    intentoBase = 0,
  ) {
    return this.queue.add(
      TRABAJO_PROCESO.importarCatalogo,
      { jobId: id, dataset, intentoBase },
      {
        jobId: id,
        ...opcionesTrabajo({
          intentos:
            config.configuracionProgramacion.maximoReintentos + 1 - intentoBase,
        }),
      },
    );
  }
}
