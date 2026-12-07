import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { Queue } from 'bullmq';
import {
  reanudarTrabajo,
  RecuperacionEjecuciones,
} from '../../ingesta/ejecuciones/recuperacion.js';
import { opcionesTrabajo } from '../../infraestructura/colas/opciones-trabajo.js';
import { RETENCION_TRABAJO } from '../../infraestructura/redis/redis.config.js';
import {
  EUROCONTROL_PRODUCTS,
  type ProductoEurocontrol,
} from './adaptador/fuente-eurocontrol.js';
import {
  COLA_EUROCONTROL,
  programadorEurocontrol,
  TRABAJO_EUROCONTROL,
} from './eurocontrol.constants.js';
import {
  IndicadoresRepository,
  servicioDe,
} from './infraestructura/indicadores.repository.js';

/** Cola de EUROCONTROL: planificador por producto, encolado y reanudación de trabajos. */
@Injectable()
export class ColaEurocontrol {
  constructor(
    @InjectQueue(COLA_EUROCONTROL) private readonly queue: Queue,
    private readonly repository: IndicadoresRepository,
    private readonly recuperacion: RecuperacionEjecuciones,
  ) {}

  async iniciar() {
    for (const producto of EUROCONTROL_PRODUCTS) await this.programar(producto);
    await this.recuperarTrabajos();
  }

  /** Sincroniza el planificador de la cola con la pausa y el cron del servicio. */
  async programar(producto: ProductoEurocontrol) {
    const { pausado, expresionCron, zonaHoraria } =
      await this.repository.programacion(producto);
    if (pausado) {
      await this.queue.removeJobScheduler(programadorEurocontrol(producto));
      return;
    }
    await this.queue.upsertJobScheduler(
      `eurocontrol-${producto}`,
      { pattern: expresionCron, tz: zonaHoraria },
      {
        name: TRABAJO_EUROCONTROL.programado,
        data: { producto },
        opts: { attempts: 1, ...RETENCION_TRABAJO },
      },
    );
  }
  private async recuperarTrabajos() {
    for (const producto of EUROCONTROL_PRODUCTS)
      await this.recuperacion.recorrer(
        [servicioDe(producto)],
        ['pending', 'running'],
        ({ id }) =>
          reanudarTrabajo(this.queue, id, () =>
            this.agregarTrabajo(producto, id),
          ),
      );
  }
  agregarTrabajo(producto: ProductoEurocontrol, ejecucionId: string) {
    return this.queue.add(
      TRABAJO_EUROCONTROL.importar,
      { producto, ejecucionId },
      {
        jobId: ejecucionId,
        ...opcionesTrabajo({ intentos: 3 }),
      },
    );
  }
}
