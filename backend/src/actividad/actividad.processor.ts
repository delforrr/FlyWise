import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { mesCalendarioAnterior } from '../ingestion/infrastructure/programacion-servicio.js';
import { ActividadService } from './actividad.service.js';
import {
  ActividadStore,
  type SnapshotAnac,
} from './infrastructure/actividad.store.js';

@Processor('actividad-queue', { concurrency: 1 })
export class ActividadProcessor extends WorkerHost {
  constructor(
    private readonly service: ActividadService,
    private readonly store: ActividadStore,
  ) {
    super();
  }
  async process(job: Job<{ ejecucionId: string }>) {
    if (job.name === 'anac-mensual')
      return this.service.ejecutar(
        mesCalendarioAnterior('UTC'),
        undefined,
        true,
      );
    const id = job.data.ejecucionId;
    const record = await this.store.ejecucionAnacOrThrow(id);
    if (record.estado === 'completed') return;
    const intento = job.attemptsStarted || job.attemptsMade + 1;
    const snapshot = record.instantaneaConfiguracion as unknown as SnapshotAnac;
    await this.store.iniciarIntento(id, intento);
    await this.store.registrarEvento(
      id,
      intento,
      'info',
      `ANAC ${snapshot.conexion.periodo}: inicio del intento ${intento}`,
    );
    try {
      const { fuente, uri } = await this.service.descargar(
        snapshot.conexion.fichaUrl,
      );
      return await this.service.importar(
        fuente,
        snapshot.conexion.periodo,
        id,
        uri,
      );
    } catch (error) {
      const mensaje =
        error instanceof Error
          ? error.message.slice(0, 500)
          : 'Falló la ingesta ANAC';
      await this.store.marcarFallida(id, mensaje);
      await this.store.registrarEvento(id, intento, 'error', mensaje);
      throw new Error(mensaje);
    }
  }
}
