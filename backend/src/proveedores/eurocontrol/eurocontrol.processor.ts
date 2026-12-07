import { Processor } from '@nestjs/bullmq';
import { ProcesadorRegistrado } from '../../infraestructura/colas/procesador-registrado.js';
import { Job } from 'bullmq';
import { ejecucionIdDe } from '../../ingesta/ejecuciones/trabajo.js';
import {
  EUROCONTROL_PRODUCTS,
  type ProductoEurocontrol,
} from './adaptador/fuente-eurocontrol.js';
import {
  COLA_EUROCONTROL,
  TRABAJO_EUROCONTROL,
} from './eurocontrol.constants.js';
import { EurocontrolService } from './eurocontrol.service.js';

@Processor(COLA_EUROCONTROL, { concurrency: 1 })
export class EurocontrolProcessor extends ProcesadorRegistrado {
  constructor(private readonly service: EurocontrolService) {
    super();
  }

  async procesar(job: Job<unknown>) {
    const producto = productoDelTrabajo(job.data);
    if (job.name === TRABAJO_EUROCONTROL.programado)
      return this.service.encolar(producto, undefined, true);
    return this.service.procesarEjecucion(
      producto,
      ejecucionIdDe(job.data),
      job.attemptsStarted || job.attemptsMade + 1,
    );
  }
}

function productoDelTrabajo(data: unknown): ProductoEurocontrol {
  const nombre = (data as { producto?: unknown } | null)?.producto;
  const producto = EUROCONTROL_PRODUCTS.find((p) => p === nombre);
  if (!producto) throw new Error('Producto EUROCONTROL desconocido');
  return producto;
}
