import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue, type ConnectionOptions } from 'bullmq';
import { destinoRedis } from '../redis/redis.config.js';

/**
 * Colas que el código ya no usa, pero que pueden seguir en Redis desde una versión anterior.
 * Un programador (`upsertJobScheduler`) persistido sigue creando trabajos aunque no quede
 * ningún worker que los atienda, y con `noeviction` esos trabajos terminan llenando Redis.
 * - `metrics-queue`: barrido OTP de métricas pendientes (programador `recalcular-pendientes`,
 *   cada 5 s), retirado en 2026-12 (docs/decisiones/0004-publicacion-otp.md).
 */
export const COLAS_RETIRADAS: readonly string[] = ['metrics-queue'];

/** Borra de Redis todas las claves de cada cola: trabajos, eventos y programadores. */
export async function retirarColas(
  connection: ConnectionOptions,
  nombres: readonly string[] = COLAS_RETIRADAS,
) {
  for (const nombre of nombres) {
    const cola = new Queue(nombre, { connection });
    try {
      // force: también borra trabajos activos; ya no hay worker que vaya a terminarlos.
      await cola.obliterate({ force: true });
    } finally {
      await cola.close();
    }
  }
}

/** Al arrancar el worker, limpia las colas retiradas; es idempotente y no frena el arranque. */
@Injectable()
export class LimpiezaColasRetiradas implements OnApplicationBootstrap {
  private readonly logger = new Logger(LimpiezaColasRetiradas.name);

  constructor(private readonly config: ConfigService) {}

  onApplicationBootstrap() {
    void retirarColas(destinoRedis(this.config)).catch((error: unknown) =>
      this.logger.warn(
        `No se pudieron borrar las colas retiradas (${COLAS_RETIRADAS.join(', ')}); se reintenta en el próximo arranque: ${error instanceof Error ? error.message : String(error)}`,
      ),
    );
  }
}
