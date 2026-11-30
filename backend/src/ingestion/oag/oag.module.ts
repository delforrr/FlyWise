import { ConfiguracionOag } from './configuracion-oag.js';
import {
  ADAPTADOR_OAG,
  AdaptadorOag,
} from '../../adapters/oag/adaptador-oag.js';
import { ConflictException, Logger, Module } from '@nestjs/common';
import { BullModule, Processor, WorkerHost } from '@nestjs/bullmq';
import { DelayedError, type Job } from 'bullmq';
import type { AdaptadorOperaciones } from '../application/adaptador-operaciones.js';
import type {
  CursorOag,
  LecturaOag,
  OperacionOag,
} from '../application/oag/alcance-oag.js';
import { CargarOag } from '../application/oag/cargar-oag.js';
import { OagController } from './oag.controller.js';
import { OagService } from './oag.service.js';
import { demoraReintentoOag, OAG_QUEUE, type TrabajoOag } from './cola-oag.js';
import { PublicacionOagStore } from '../infrastructure/publicacion-oag.store.js';
import { ConfigService } from '@nestjs/config';
import { RedisService } from '../../infrastructure/redis/redis.service.js';
import { cuotaOag } from './cuota-oag.js';
import {
  OAG_CLAVE_ENTORNO,
  OAG_LIMITE_PREVIO,
} from '../../adapters/oag/flight-info.js';
import { DisparoOmitido } from '../infrastructure/programacion-servicio.js';

@Processor(OAG_QUEUE, {
  concurrency: 1,
  settings: { backoffStrategy: demoraReintentoOag },
})
export class OagProcessor extends WorkerHost {
  private readonly logger = new Logger(OagProcessor.name);

  constructor(private readonly oag: OagService) {
    super();
  }

  async process(job: Job<TrabajoOag>, token?: string) {
    if (job.name === 'recuperar') return this.oag.recuperar();
    if (job.name === 'programada') {
      if (!job.id) return;
      try {
        return await this.oag.ejecutarProgramada(job.id, job.data.cron);
      } catch (error) {
        if (error instanceof DisparoOmitido) return;
        if (!(error instanceof ConflictException)) throw error;
        this.logger.warn(error.getResponse());
        return;
      }
    }
    if (job.data.reintentarDesde && job.data.reintentarDesde > Date.now()) {
      await job.moveToDelayed(job.data.reintentarDesde, token);
      throw new DelayedError();
    }
    return this.oag.importar(job);
  }
}

export const proveedoresOag = [
  {
    provide: ADAPTADOR_OAG,
    inject: [ConfigService, RedisService],
    useFactory: (config: ConfigService, redis: RedisService) =>
      new AdaptadorOag(
        () => process.env[OAG_CLAVE_ENTORNO],
        Number(config.get('OAG_PAGE_SIZE', OAG_LIMITE_PREVIO)),
        (clave) =>
          cuotaOag(
            redis.getClient(),
            clave,
            Number(config.get('OAG_MIN_REQUEST_INTERVAL_MS', 0)),
          ),
      ),
  },
  PublicacionOagStore,
  ConfiguracionOag,
  {
    provide: CargarOag,
    inject: [ADAPTADOR_OAG, PublicacionOagStore],
    useFactory: (
      adaptador: AdaptadorOperaciones<LecturaOag, OperacionOag, CursorOag>,
      repositorio: PublicacionOagStore,
    ) => new CargarOag(adaptador, repositorio),
  },
  OagService,
];

@Module({
  imports: [BullModule.registerQueue({ name: OAG_QUEUE })],
  exports: [OagService, ConfiguracionOag],
  controllers: [OagController],
  providers: [...proveedoresOag, OagProcessor],
})
export class OagModule {}
