import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  LECTURA_COLAS,
  type LecturaColas,
} from '../monitoreo/lectura-colas.js';
import { COLA_PROCESOS } from './procesos.constants.js';

/** Agrega a cada servicio la próxima ejecución real de su cron en BullMQ. */
@Injectable()
export class ProximasEjecuciones {
  private readonly logger = new Logger(ProximasEjecuciones.name);

  constructor(@Inject(LECTURA_COLAS) private readonly colas: LecturaColas) {}

  /** El id del servicio es el del planificador; sin cron (o sin Redis) la fecha es null. */
  async anotar<T extends { id: string }>(servicios: T[]) {
    const proximas = await this.colas
      .proximasEjecuciones(COLA_PROCESOS)
      .catch((error: unknown) => {
        this.logger.warn(
          `No se leyeron las próximas ejecuciones: ${String(error)}`,
        );
        return new Map<string, Date>();
      });
    return servicios.map((servicio) => ({
      ...servicio,
      proximaEjecucion: proximas.get(servicio.id)?.toISOString() ?? null,
    }));
  }
}
