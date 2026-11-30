import type { ProductoEurocontrol } from '../adapters/eurocontrol/eurocontrol-source.js';
import { RETENCION_TRABAJO } from '../infrastructure/redis/redis.config.js';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import {
  EUROCONTROL_PRODUCTS,
  EUROCONTROL_URLS,
  checksumArchivo,
  descargarLibroEurocontrol,
} from '../adapters/eurocontrol/eurocontrol-source.js';
import { readEurocontrolWorkbook } from '../adapters/eurocontrol/eurocontrol-workbook.js';
import type { ConsultaIndicadoresDto } from './indicadores.dto.js';
import { IndicadoresStore } from './infrastructure/indicadores.store.js';

const PROGRAMACION_UTC = '0 4 1 * *';

@Injectable()
export class EurocontrolService implements OnModuleInit {
  constructor(
    private readonly store: IndicadoresStore,
    @InjectQueue('eurocontrol-queue') private readonly queue: Queue,
  ) {}
  async onModuleInit() {
    for (const producto of EUROCONTROL_PRODUCTS)
      await this.queue.upsertJobScheduler(
        `eurocontrol-${producto}`,
        { pattern: PROGRAMACION_UTC, tz: 'UTC' },
        {
          name: 'scheduled-eurocontrol',
          data: { producto },
          opts: {
            attempts: 1,
            ...RETENCION_TRABAJO,
          },
        },
      );
    await this.recoverJobs();
  }
  private async recoverJobs() {
    for (const producto of EUROCONTROL_PRODUCTS) {
      let cursor = '';
      for (;;) {
        const executions = await this.store.ejecucionesPendientes(
          producto,
          cursor,
        );
        for (const { id } of executions) {
          const job = await this.queue.getJob(id);
          const state = await job?.getState();
          if (job && (state === 'completed' || state === 'failed')) {
            try {
              await job.retry(state, {
                resetAttemptsMade: true,
                resetAttemptsStarted: true,
              });
            } catch (error) {
              if ((await job.getState()) === state) throw error;
            }
          } else if (state === undefined || state === 'unknown') {
            await this.addJob(producto, id);
          }
        }
        if (executions.length < 100) break;
        cursor = executions[executions.length - 1].id;
      }
    }
  }
  private addJob(producto: ProductoEurocontrol, ejecucionId: string) {
    return this.queue.add(
      'import-eurocontrol',
      { producto, ejecucionId },
      {
        jobId: ejecucionId,
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        ...RETENCION_TRABAJO,
      },
    );
  }
  async sources() {
    const fuentes = await this.store.fuentes();
    return fuentes.map((fuente) => ({
      ...fuente,
      programacionUtc: PROGRAMACION_UTC,
    }));
  }

  async schedule(producto: ProductoEurocontrol, pausado: boolean) {
    await this.store.actualizarProgramacion(producto, pausado);
    return { producto, pausado, programacionUtc: PROGRAMACION_UTC };
  }
  async enqueue(
    producto: ProductoEurocontrol,
    solicitanteId?: string,
    scheduled = false,
  ) {
    if (scheduled) {
      const pausado = await this.store.programacionPausada(producto);
      if (pausado !== false) return { pausado: true };
    }
    const job = await this.store.crearEjecucion(
      producto,
      EUROCONTROL_URLS[producto],
      solicitanteId,
    );
    try {
      await this.addJob(producto, job.id);
    } catch {
      await this.store.marcarFallida(
        job.id,
        'No fue posible encolar EUROCONTROL',
      );
      throw new BadRequestException('No fue posible encolar EUROCONTROL');
    }
    return { ejecucionId: job.id };
  }
  async retry(id: string, solicitanteId?: string) {
    const job = await this.store.buscarEjecucion(id);
    if (!job || !job.fuente.startsWith('EUROCONTROL:'))
      throw new NotFoundException('Ejecución EUROCONTROL no encontrada');
    if (job.estado !== 'failed')
      throw new BadRequestException('Sólo se reintentan ejecuciones fallidas');
    return this.enqueue(
      job.fuente.slice('EUROCONTROL:'.length) as ProductoEurocontrol,
      solicitanteId,
    );
  }
  download(producto: ProductoEurocontrol) {
    return descargarLibroEurocontrol(producto);
  }

  async importWorkbook(
    producto: ProductoEurocontrol,
    path: string,
    ejecucionId: string,
  ) {
    const job = await this.store.buscarEjecucion(ejecucionId);
    if (
      !job ||
      job.estado !== 'running' ||
      job.fuente !== `EUROCONTROL:${producto}`
    )
      throw new BadRequestException('Ejecución EUROCONTROL incompatible');
    const checksum = await checksumArchivo(path);
    const snapshot = await this.store.prepararInstantanea(
      ejecucionId,
      producto,
      checksum,
      EUROCONTROL_URLS[producto],
    );
    if (snapshot.publicada)
      throw new BadRequestException(
        'La ejecución ya tiene una instantánea publicada',
      );
    let processed = 0;
    const result = await readEurocontrolWorkbook(
      path,
      producto,
      async (rows) => {
        processed += rows.length;
        await this.store.guardarLote(ejecucionId, snapshot.id, rows, processed);
      },
    );
    await this.store.publicar({
      instantaneaId: snapshot.id,
      ejecucionId,
      intento: job.intento,
      checksum,
      aviso: result.aviso,
      metodologia: result.metadata,
      total: result.total,
    });
    return {
      instantaneaId: snapshot.id,
      processed: result.total,
      discarded: 0,
    };
  }
  list(query: ConsultaIndicadoresDto) {
    return this.store.listar(query);
  }

  snapshots(query: ConsultaIndicadoresDto) {
    return this.store.instantaneas(query);
  }
}
