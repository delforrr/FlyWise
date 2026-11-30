import { ahoraUtc } from '../infrastructure/postgres/timestamp.js';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job, UnrecoverableError } from 'bullmq';
import { Logger, type BeforeApplicationShutdown } from '@nestjs/common';
import { Readable } from 'node:stream';
import { CatalogImportService } from './catalog-import.service.js';
import { PrismaService } from '../infrastructure/postgres/prisma.service.js';
import { CARGA_LOCAL_RETIRADA, PipelinesService } from './pipelines.service.js';
import { CATALOG_TARGETS } from './dto/pipeline.dto.js';
import { openCsvSource } from '../adapters/http-source.js';
import {
  borrarCarga,
  CARGA_NO_DISPONIBLE,
  leerCarga,
} from './cargas-archivo.js';
import { ServiciosOperacionesService } from './servicios-operaciones.service.js';
import type { DisparoServicio } from '../ingestion/infrastructure/programacion-servicio.js';

@Processor('etl-queue', { concurrency: 1 })
export class EtlProcessor
  extends WorkerHost
  implements BeforeApplicationShutdown
{
  private readonly logger = new Logger(EtlProcessor.name);
  constructor(
    private readonly catalogImport: CatalogImportService,
    private readonly prisma: PrismaService,
    private readonly pipelines: PipelinesService,
    private readonly operaciones: ServiciosOperacionesService,
  ) {
    super();
  }

  async beforeApplicationShutdown() {
    await this.worker.close();
  }

  async process(
    job: Job<{
      jobId: string;
      dataset: string;
      intentoBase?: number;
      pipelineId?: string;
      plan?: Omit<DisparoServicio, 'id'>;
      operaciones?: boolean;
    }>,
  ) {
    if (job.name === 'recuperar-catalogos') return this.pipelines.recuperar();
    if (job.name === 'scheduled-pipeline') {
      const { pipelineId, plan, operaciones } = job.data;
      if (!pipelineId || !plan || !job.id) return;
      const disparo = { ...plan, id: job.id };
      return operaciones
        ? this.operaciones.ejecutar(pipelineId, undefined, [], disparo)
        : this.pipelines.run(pipelineId, undefined, disparo);
    }
    const { jobId: ejecucionId } = job.data;
    const record = await this.prisma.models.EjecucionEtl.firstOrThrow({
      id: ejecucionId,
    });
    if (!record.instantaneaConfiguracion) {
      await this.pipelines.cerrarCargaLocal(record);
      throw new UnrecoverableError(CARGA_LOCAL_RETIRADA);
    }
    const dataset = CATALOG_TARGETS.find((target) => target === record.fuente);
    if (!['pending', 'running'].includes(record.estado)) return;
    const intentoBase = job.data.intentoBase ?? 0;
    const numeroIntento = job.attemptsStarted || job.attemptsMade + 1;
    const intento = record.intento + 1;
    const maximo = job.opts?.attempts ?? 1;
    if (numeroIntento > maximo || intento > intentoBase + maximo)
      throw new UnrecoverableError('La cola agotó los intentos de ingesta');
    const reservada = await this.prisma.models.EjecucionEtl.where({
      id: ejecucionId,
      intento: record.intento,
      estado: record.estado,
    }).update({
      estado: 'running',
      intento,
      iniciadoEn: ahoraUtc(),
      finalizadoEn: null,
      mensajeError: null,
      checksumFuente: null,
      filasTotales: 0,
      filasProcesadas: 0,
      filasInsertadas: 0,
      filasDescartadas: 0,
    });
    if (!reservada) return;
    await this.prisma.models.EventoEjecucionEtl.create({
      ejecucionId,
      intento,
      nivel: 'info',
      mensaje: `Inicio del intento ${intento}`,
    });
    try {
      if (!dataset) throw new Error('Dataset no soportado');
      const config = await this.pipelines.validateConfiguration(
        dataset,
        record.instantaneaConfiguracion,
      );
      const conexion = config.conexion;
      const fuente = Readable.from(
        (async function* () {
          if (conexion.tipoFuente === 'archivo') {
            if (!conexion.archivoId) throw new Error(CARGA_NO_DISPONIBLE);
            yield* await leerCarga(conexion.archivoId);
            return;
          }
          yield* await openCsvSource(
            conexion,
            config.configuracionProgramacion.tiempoLimiteSegundos,
          );
        })(),
      );
      const {
        processed: filasProcesadas,
        inserted: filasInsertadas,
        discarded: filasDescartadas,
      } = await this.catalogImport.importCatalog(
        dataset,
        fuente,
        ejecucionId,
        config,
        intento,
      );
      await this.prisma.models.EventoEjecucionEtl.create({
        ejecucionId,
        intento,
        nivel: 'info',
        mensaje: `${dataset}: ${filasProcesadas} procesadas, ${filasInsertadas} nuevas, ${filasDescartadas} descartadas`,
      });
      const completada = await this.prisma.models.EjecucionEtl.where({
        id: ejecucionId,
        intento,
        estado: 'running',
      }).update({
        estado: 'completed',
        finalizadoEn: ahoraUtc(),
      });
      if (!completada) return;
      await this.prisma.models.EventoEjecucionEtl.create({
        ejecucionId,
        intento,
        nivel: 'success',
        mensaje: 'Ingesta completada',
      });
      // Un archivo subido se conserva mientras pueda reintentarse; completado, se borra.
      if (conexion.tipoFuente === 'archivo' && conexion.archivoId)
        await borrarCarga(conexion.archivoId).catch(() =>
          this.logger.warn(
            `${ejecucionId}: no se pudo borrar el archivo cargado`,
          ),
        );
      return {
        success: true,
        filasProcesadas,
        filasInsertadas,
        filasDescartadas,
      };
    } catch (error) {
      const mensaje =
        error instanceof Error && error.message === CARGA_NO_DISPONIBLE
          ? CARGA_NO_DISPONIBLE
          : 'Falló la lectura o persistencia del catálogo; el reintento es idempotente';
      const detalleEsquema =
        error instanceof Error &&
        'sqlState' in error &&
        (error.sqlState === '42703' || error.sqlState === '42P01')
          ? ` [PostgreSQL ${error.sqlState}] ${error.message}`
          : '';
      this.logger.error(`${ejecucionId}: ${mensaje}${detalleEsquema}`);
      const agotado =
        numeroIntento >= maximo || intento >= intentoBase + maximo;
      const actualizada = await this.prisma.models.EjecucionEtl.where({
        id: ejecucionId,
        intento,
        estado: 'running',
      }).update({
        ...(agotado && { estado: 'failed', finalizadoEn: ahoraUtc() }),
        mensajeError: mensaje,
      });
      if (actualizada)
        await this.prisma.models.EventoEjecucionEtl.create({
          ejecucionId,
          intento,
          nivel: 'error',
          mensaje,
        });
      throw new Error(mensaje);
    }
  }
}
