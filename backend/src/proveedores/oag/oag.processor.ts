import { Processor } from '@nestjs/bullmq';
import { ProcesadorRegistrado } from '../../infraestructura/colas/procesador-registrado.js';
import { DelayedError, type Job } from 'bullmq';
import {
  COLA_OAG,
  demoraReintentoOag,
  TRABAJO_OAG,
  type TrabajoOag,
} from './cola-oag.js';
import { ejecucionIdDe } from '../../ingesta/ejecuciones/trabajo.js';
import { CampaniaOag } from './campania-oag.service.js';
import { OagService } from './oag.service.js';

@Processor(COLA_OAG, {
  concurrency: 1,
  settings: { backoffStrategy: demoraReintentoOag },
})
export class OagProcessor extends ProcesadorRegistrado {
  constructor(
    private readonly oag: OagService,
    private readonly campania: CampaniaOag,
  ) {
    super();
  }

  async procesar(job: Job<TrabajoOag>, token?: string) {
    if (job.name === TRABAJO_OAG.recuperar) {
      await this.oag.recuperar();
      return this.campania.continuar();
    }
    ejecucionIdDe(job.data);
    if (job.data.reintentarDesde && job.data.reintentarDesde > Date.now()) {
      await job.moveToDelayed(job.data.reintentarDesde, token);
      throw new DelayedError();
    }
    return this.oag.importar(job);
  }
}
