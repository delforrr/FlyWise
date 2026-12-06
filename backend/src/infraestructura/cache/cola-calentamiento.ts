import { InjectQueue } from '@nestjs/bullmq';
import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import type { Queue } from 'bullmq';
import { opcionesTrabajo } from '../colas/opciones-trabajo.js';
import { RETENCION_PERIODICA } from '../redis/redis.config.js';
import type { DominioCache } from './cambios-publicados.js';
import {
  COLA_CALENTAMIENTO,
  TRABAJO_CALENTAR_CACHE,
} from './calentamiento-cache.js';
import { LecturasCacheService } from './lecturas-cache.service.js';

export interface TrabajoCalentamiento {
  dominio: DominioCache;
  generacion: number;
}

/** Espera para agrupar ráfagas de invalidaciones (una importación por lotes) en un solo calentamiento. */
const ESPERA_AGRUPACION_MS = 1000;

/** Encola `calentar-cache` cada vez que la caché se invalida; lo ejecuta el worker. */
@Injectable()
export class ColaCalentamiento implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ColaCalentamiento.name);
  private darDeBaja?: () => void;

  constructor(
    @InjectQueue(COLA_CALENTAMIENTO) readonly queue: Queue,
    private readonly cache: LecturasCacheService,
  ) {}

  onModuleInit() {
    this.darDeBaja = this.cache.alInvalidar((dominio, generacion) =>
      this.encolar({ dominio, generacion }),
    );
  }

  onModuleDestroy() {
    this.darDeBaja?.();
  }

  /**
   * El jobId es determinístico por dominio y generación: repetir el aviso no duplica el
   * trabajo (BullMQ ignora un id existente). El id no admite ':'.
   */
  async encolar(trabajo: TrabajoCalentamiento) {
    try {
      await this.queue.add(TRABAJO_CALENTAR_CACHE, trabajo, {
        jobId: `calentar-${trabajo.dominio}-${trabajo.generacion}`,
        delay: ESPERA_AGRUPACION_MS,
        ...opcionesTrabajo({
          intentos: 3,
          retencion: RETENCION_PERIODICA,
        }),
      });
    } catch (error) {
      this.logger.warn(
        `No se pudo encolar el calentamiento (${error instanceof Error ? error.message : 'error'})`,
      );
    }
  }
}
