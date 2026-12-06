import { Injectable } from '@nestjs/common';
import type { Ejecucion } from '../ejecuciones/ejecuciones.repository.js';
import { RecuperacionEjecuciones } from '../ejecuciones/recuperacion.js';
import { ColaProcesos } from './cola-procesos.js';
import { type CatalogTarget } from './dto/proceso.dto.js';
import { EjecucionProcesos } from './ejecucion-procesos.service.js';
import { ServiciosRepository } from './servicios.repository.js';

/** Cierra o vuelve a encolar las ejecuciones de catálogo que la cola perdió. */
@Injectable()
export class RecuperacionProcesos {
  constructor(
    private readonly servicios: ServiciosRepository,
    private readonly cola: ColaProcesos,
    private readonly recorrido: RecuperacionEjecuciones,
    private readonly ejecucion: EjecucionProcesos,
  ) {}

  async reconciliarFallidas() {
    const catalogos = new Map(
      (await this.servicios.idsYDestinosDeCatalogos()).map(
        ({ id, entidadDestino }) => [id, entidadDestino],
      ),
    );
    await this.recorrido.recorrer(
      [...catalogos.keys()],
      ['pending', 'running'],
      (ejecucion) =>
        this.reconciliar(
          ejecucion,
          catalogos.get(ejecucion.servicioId) as CatalogTarget,
        ),
    );
  }

  private async reconciliar(ejecucion: Ejecucion, dataset: CatalogTarget) {
    const { id } = ejecucion;
    const job = await this.cola.queue.getJob(id);
    const estado = await job?.getState();
    if (job && estado !== 'failed' && estado !== 'completed') return;
    if (!job && (await this.ejecucion.reencolar(ejecucion, dataset))) return;
    const mensaje =
      job?.failedReason === 'Postgres client is closed'
        ? 'La conexión con PostgreSQL se cerró durante la ingesta. Podés reintentar.'
        : 'La cola agotó los intentos de ingesta. Podés reintentar.';
    await this.recorrido.cerrarSinProcesar(
      ejecucion,
      [ejecucion.estado],
      mensaje,
    );
  }
}
