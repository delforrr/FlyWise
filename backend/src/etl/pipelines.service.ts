import {
  RETENCION_TRABAJO,
  RETENCION_PERIODICA,
} from '../infrastructure/redis/redis.config.js';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  OnModuleInit,
  ValidationPipe,
  Logger,
} from '@nestjs/common';
import { and } from '@prisma/orm-postgres/orm-client';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import {
  coincideProgramacion,
  disparoNuevo,
  mesCalendarioAnterior,
  validarProgramacion,
  type DisparoServicio,
} from '../ingestion/infrastructure/programacion-servicio.js';
import { exigirServicioDisponible } from '../ingestion/infrastructure/admision-operaciones.js';
import { esDatasetOpenFlights } from '../adapters/catalog.js';
import { Transform } from 'node:stream';
import { pipeline as proceso } from 'node:stream/promises';
import csv from 'csv-parser';
import { PrismaService } from '../infrastructure/postgres/prisma.service.js';
import {
  CATALOG_FIELDS,
  CATALOG_TARGETS,
  CreatePipelineDto,
  PipelineConnectionDto,
  PipelineExecutionDto,
  type CatalogTarget,
  type UpdatePipelineDto,
} from './dto/pipeline.dto.js';
import {
  openCsvSource,
  redactSourceRow,
  sourceHeaders,
  validateSourceUrl,
} from '../adapters/http-source.js';
import {
  timestampToDate,
  ahoraUtc,
} from '../infrastructure/postgres/timestamp.js';
import { SERVICIOS_SISTEMA } from './servicios-sistema.js';
import { borrarCarga, type ArchivoSubido } from './cargas-archivo.js';
import {
  configuracionDe,
  filaDe,
  vistaServicio,
  proveedorDeConexion,
  uriFuenteDe,
  type ConexionHttp,
  type PipelineConfiguration,
} from '../adapters/pipeline-configuration.js';
import { randomUUID } from 'node:crypto';

// ANAC y EUROCONTROL programan sus propias colas; este planificador cubre catálogos y operaciones.
const PROGRAMABLES = [...CATALOG_TARGETS, 'otp_metrics' as const];
const esProgramable = (entidad: string) =>
  (PROGRAMABLES as readonly string[]).includes(entidad);

@Injectable()
export class PipelinesService implements OnModuleInit {
  private readonly logger = new Logger(PipelinesService.name);
  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue('etl-queue') private readonly queue: Queue,
  ) {}

  async onModuleInit() {
    await this.queue.setGlobalConcurrency(1);
    await this.prisma.models.Servicio.createAndCount(SERVICIOS_SISTEMA, {
      onConflict: 'skip',
    });
    await this.queue.upsertJobScheduler(
      'recuperar-catalogos',
      { every: 15000 },
      {
        name: 'recuperar-catalogos',
        opts: RETENCION_PERIODICA,
      },
    );
    await this.recuperar();
  }

  async recuperar() {
    let cursor = '';
    for (;;) {
      const servicios = await this.prisma.models.Servicio.where((row) =>
        and(row.id.gt(cursor), row.entidadDestino.in(PROGRAMABLES)),
      )
        .select('id')
        .orderBy((row) => row.id.asc())
        .limit(100)
        .all();
      for (const { id } of servicios) await this.reconciliarProgramacion(id);
      if (servicios.length < 100) break;
      cursor = servicios[servicios.length - 1].id;
    }
    await this.reconcileFailedExecutions();
  }

  private async reconcileFailedExecutions() {
    const catalogos = new Map(
      (
        await this.prisma.models.Servicio.where((servicio) =>
          servicio.entidadDestino.in([...CATALOG_TARGETS]),
        )
          .select('id', 'entidadDestino')
          .all()
      ).map(({ id, entidadDestino }) => [id, entidadDestino]),
    );
    let cursor = '';
    for (;;) {
      const rows = await this.prisma.models.Ejecucion.where((row) =>
        and(
          row.id.gt(cursor),
          row.estado.in(['pending', 'running']),
          row.servicioId.in([...catalogos.keys()]),
        ),
      )
        .select(
          'id',
          'intento',
          'estado',
          'servicioId',
          'iniciadoEn',
          'instantaneaConfiguracion',
        )
        .orderBy((row) => row.id.asc())
        .limit(100)
        .all();
      for (const row of rows) {
        const { id, intento } = row;
        const dataset = catalogos.get(row.servicioId) as CatalogTarget;
        const job = await this.queue.getJob(id);
        const estado = await job?.getState();
        if (job && estado !== 'failed' && estado !== 'completed') continue;
        if (!job) {
          const config = await this.validateConfiguration(
            dataset,
            row.instantaneaConfiguracion,
          ).catch((error: unknown) => {
            if (!(error instanceof BadRequestException)) throw error;
            return null;
          });
          if (
            config &&
            intento <= config.configuracionProgramacion.maximoReintentos
          ) {
            await this.encolarCatalogo(id, dataset, config, intento);
            continue;
          }
        }
        const mensaje =
          job?.failedReason === 'Postgres client is closed'
            ? 'La conexión con PostgreSQL se cerró durante la ingesta. Podés reintentar.'
            : 'La cola agotó los intentos de ingesta. Podés reintentar.';
        await this.prisma.db.transaction(async (tx) => {
          const execution = await tx.orm.public.Ejecucion.where({
            id,
            intento,
            estado: row.estado,
          }).update({
            estado: 'failed',
            finalizadoEn: row.iniciadoEn ? ahoraUtc() : null,
            mensajeError: mensaje,
          });
          if (execution)
            await tx.orm.public.EventoEjecucion.create({
              ejecucionId: id,
              intento,
              nivel: 'error',
              mensaje,
            });
        });
      }
      if (rows.length < 100) return;
      cursor = rows[rows.length - 1].id;
    }
  }

  private catalogos() {
    return this.prisma.models.Servicio.where({ archivadoEn: null }).where(
      (servicio) => servicio.entidadDestino.in([...CATALOG_TARGETS]),
    );
  }

  async list() {
    const filas = await this.catalogos()
      .orderBy((p) => p.creadoEn.desc())
      .limit(1000)
      .all();
    return filas.map((fila) => vistaServicio(fila));
  }

  private async fila(id: string) {
    const row = await this.catalogos().where({ id }).first();
    if (!row) throw new NotFoundException('Pipeline no encontrado');
    return row;
  }

  async find(id: string) {
    return vistaServicio(await this.fila(id));
  }

  async validateConfiguration(fuente: string, configuration: unknown) {
    if (
      !configuration ||
      typeof configuration !== 'object' ||
      Array.isArray(configuration)
    )
      throw new BadRequestException('Configuración de ejecución inválida');
    const dto = (await new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }).transform(
      { ...configuration, entidadDestino: fuente },
      { type: 'body', metatype: PipelineExecutionDto },
    )) as PipelineExecutionDto;
    this.validate(dto);
    // validate() ya comprobó que la conexión cumple su variante (HTTP o archivo).
    return {
      conexion: dto.conexion as PipelineConfiguration['conexion'],
      mapeoEsquema: dto.mapeoEsquema,
      configuracionProgramacion: dto.configuracionProgramacion,
    } satisfies PipelineConfiguration;
  }

  private validate(dto: PipelineExecutionDto) {
    validarProgramacion(dto.configuracionProgramacion);
    if (dto.conexion.tipoFuente === 'archivo') {
      if (
        dto.conexion.urlEndpoint ||
        dto.conexion.headers?.length ||
        dto.conexion.proveedor
      )
        throw new BadRequestException(
          'Un servicio de archivo no usa URL, cabeceras ni proveedor',
        );
      if (dto.configuracionProgramacion.expresionCron)
        throw new BadRequestException(
          'Un servicio de archivo se carga a mano; no admite programación',
        );
    } else {
      validateSourceUrl(dto.conexion.urlEndpoint ?? '');
      sourceHeaders(dto.conexion as PipelineConfiguration['conexion']);
    }
    if (dto.conexion.proveedor === 'ourairports') {
      if (
        !['paises', 'aeropuertos'].includes(dto.entidadDestino) ||
        !dto.conexion.csvConCabecera ||
        dto.mapeoEsquema.length
      )
        throw new BadRequestException(
          'OurAirports requiere países o aeropuertos, cabecera y mapeo propio',
        );
      return;
    }
    const destino = dto.entidadDestino;
    if (!esDatasetOpenFlights(destino))
      throw new BadRequestException(
        'Países y aeropuertos se importan solo desde OurAirports',
      );
    const fields = dto.mapeoEsquema.map((rule) => rule.campoDestino);
    if (
      new Set(fields).size !== fields.length ||
      fields.some((campo) => !CATALOG_FIELDS[destino].includes(campo))
    )
      throw new BadRequestException(
        'Mapeo duplicado o campo de destino desconocido',
      );
    const required =
      destino === 'rutas' ? ['escalas'] : ['idOpenflights', 'nombre'];
    if (required.some((campo) => !fields.includes(campo)))
      throw new BadRequestException(
        'El mapeo no cubre los campos obligatorios del destino',
      );
    if (
      dto.entidadDestino === 'rutas' &&
      (!fields.some((f) =>
        ['codigoOrigen', 'idOpenflightsOrigen'].includes(f),
      ) ||
        !fields.some((f) =>
          ['codigoDestino', 'idOpenflightsDestino'].includes(f),
        ))
    )
      throw new BadRequestException(
        'El mapeo debe identificar origen y destino',
      );
  }

  async reconciliarProgramacion(id: string) {
    await this.prisma.db.transaction(async (tx) => {
      const row = await tx.orm.public.Servicio.where({ id })
        .forUpdate()
        .first();
      const actual = await this.queue.getJobScheduler(id);
      if (
        !row ||
        row.pausado ||
        row.archivadoEn ||
        !row.expresionCron ||
        !esProgramable(row.entidadDestino)
      ) {
        if (actual) await this.queue.removeJobScheduler(id);
        return;
      }
      const { expresionCron, zonaHoraria } = row;
      try {
        validarProgramacion({ expresionCron, zonaHoraria });
      } catch (error) {
        if (!(error instanceof BadRequestException)) throw error;
        if (actual) await this.queue.removeJobScheduler(id);
        this.logger.warn(`Servicio ${id}: programación inválida`);
        return;
      }
      const planDisparo = {
        expresionCron,
        zonaHoraria,
        revision: row.actualizadoEn,
      };
      const template = actual?.template?.data as
        { plan?: typeof planDisparo } | undefined;
      if (
        actual?.pattern === expresionCron &&
        actual.tz === zonaHoraria &&
        template?.plan?.revision === row.actualizadoEn
      )
        return;
      await this.queue.upsertJobScheduler(
        id,
        { pattern: expresionCron, tz: zonaHoraria },
        {
          name: 'scheduled-pipeline',
          data: {
            pipelineId: id,
            plan: planDisparo,
            operaciones: row.entidadDestino === 'otp_metrics',
          },
          opts: RETENCION_TRABAJO,
        },
      );
    });
  }

  async sincronizarProgramacion(id: string) {
    try {
      await this.reconciliarProgramacion(id);
    } catch {
      this.logger.warn(
        `Servicio ${id}: sincronización de programación pendiente de recuperación`,
      );
    }
  }

  async create(dto: CreatePipelineDto) {
    dto = (await new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }).transform(dto, {
      type: 'body',
      metatype: CreatePipelineDto,
    })) as CreatePipelineDto;
    this.validate(dto);
    const row = await this.prisma.models.Servicio.create({
      nombre: dto.nombre,
      descripcion: dto.descripcion ?? '',
      entidadDestino: dto.entidadDestino,
      proveedor: proveedorDeConexion(dto.conexion),
      pausado: true,
      ...filaDe(copiaConfiguracion(dto)),
    });
    return vistaServicio(row);
  }

  async update(id: string, patch: UpdatePipelineDto) {
    const row = await this.find(id);
    const dto = (await new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }).transform(
      {
        nombre: row.nombre,
        descripcion: row.descripcion,
        entidadDestino: row.entidadDestino,
        pausado: row.pausado,
        conexion: row.conexion,
        mapeoEsquema: row.mapeoEsquema,
        configuracionProgramacion: row.configuracionProgramacion,
        ...patch,
      },
      { type: 'body', metatype: CreatePipelineDto },
    )) as CreatePipelineDto;
    this.validate(dto);
    const saved = await this.prisma.models.Servicio.where({
      id,
      archivadoEn: null,
    }).update({
      nombre: patch.nombre === undefined ? undefined : dto.nombre,
      descripcion:
        patch.descripcion === undefined ? undefined : dto.descripcion,
      entidadDestino: patch.entidadDestino,
      pausado: patch.pausado,
      ...(patch.conexion && {
        proveedor: proveedorDeConexion(dto.conexion, row.proveedor),
      }),
      ...((patch.conexion ||
        patch.mapeoEsquema ||
        patch.configuracionProgramacion) &&
        filaDe(copiaConfiguracion(dto))),
    });
    if (!saved) throw new NotFoundException('Pipeline no encontrado');
    await this.sincronizarProgramacion(id);
    return vistaServicio(saved);
  }

  async archive(id: string) {
    const row = await this.find(id);
    if (row.esSistema)
      throw new BadRequestException(
        'Los pipelines de sistema no pueden archivarse',
      );
    const saved = await this.prisma.models.Servicio.where({ id }).update({
      archivadoEn: ahoraUtc(),
      pausado: true,
    });
    if (!saved) throw new NotFoundException('Pipeline no encontrado');
    await this.sincronizarProgramacion(id);
    return saved;
  }

  async run(id: string, solicitanteId?: string, disparo?: DisparoServicio) {
    const row = await this.fila(id).catch((error: unknown) => {
      if (disparo && error instanceof NotFoundException) return null;
      throw error;
    });
    if (!row || (disparo && !coincideProgramacion(row, disparo))) return null;
    if (row.pausado) {
      if (disparo) return null;
      throw new ConflictException('Pipeline pausado');
    }
    const configuration = configuracionDe(row);
    if (configuration.conexion.tipoFuente === 'archivo')
      throw new BadRequestException(
        'Este servicio se carga con un archivo. Subilo para ejecutarlo.',
      );
    return this.enqueue(
      row.entidadDestino as CatalogTarget,
      configuration,
      row.id,
      solicitanteId,
      disparo,
    );
  }

  /** Ejecuta un servicio de tipo archivo con el archivo recién subido; si no se admite, lo borra. */
  async runArchivo(id: string, archivo: ArchivoSubido, solicitanteId: string) {
    try {
      const row = await this.fila(id);
      const configuracion = configuracionDe(row);
      const conexion = configuracion.conexion;
      if (conexion.tipoFuente !== 'archivo')
        throw new BadRequestException('Este servicio no se carga con archivos');
      if (row.pausado) throw new ConflictException('Pipeline pausado');
      const resultado = await this.enqueue(
        row.entidadDestino as CatalogTarget,
        {
          ...configuracion,
          conexion: {
            ...conexion,
            archivoId: archivo.filename,
            nombreArchivo: archivo.originalname.slice(0, 255),
          },
        },
        row.id,
        solicitanteId,
      );
      if (!resultado) throw new ConflictException('La ejecución cambió');
      return resultado;
    } catch (error) {
      await borrarCarga(archivo.filename).catch(() => undefined);
      throw error;
    }
  }

  private async enqueue(
    dataset: CatalogTarget,
    configuration: PipelineConfiguration,
    servicioId: string,
    solicitanteId?: string,
    disparo?: DisparoServicio,
  ) {
    configuration = await this.validateConfiguration(dataset, configuration);
    const datos = {
      id: randomUUID(),
      servicioId,
      solicitanteId,
      instantaneaConfiguracion: configuration,
      estado: 'pending' as const,
      uriFuente: uriFuenteDe(configuration.conexion),
    };
    const creada = disparo
      ? await this.prisma.db.transaction(async (tx) => {
          const fila = await exigirServicioDisponible(tx, {
            id: servicioId,
            actualizadoEn: disparo.revision,
          });
          if (
            !coincideProgramacion(fila, disparo) ||
            !(await disparoNuevo(tx, disparo.id))
          )
            return 0;
          // La clave única descarta un disparo concurrente del mismo cron.
          return tx.orm.public.Ejecucion.createAndCount(
            [
              {
                ...datos,
                claveDisparo: disparo.id,
                periodo: mesCalendarioAnterior(disparo.zonaHoraria),
              },
            ],
            { onConflict: 'skip' },
          );
        })
      : (await this.prisma.models.Ejecucion.create(datos), 1);
    if (!creada) return null;
    try {
      await this.encolarCatalogo(datos.id, dataset, configuration);
    } catch {
      this.logger.warn(
        `Catálogo ${datos.id}: encolado pendiente de recuperación`,
      );
    }
    return { ejecucionId: datos.id };
  }

  private encolarCatalogo(
    id: string,
    dataset: CatalogTarget,
    config: PipelineConfiguration,
    intentoBase = 0,
  ) {
    return this.queue.add(
      'process-dataset',
      { jobId: id, dataset, intentoBase },
      {
        jobId: id,
        attempts:
          config.configuracionProgramacion.maximoReintentos + 1 - intentoBase,
        backoff: { type: 'exponential', delay: 2000 },
        ...RETENCION_TRABAJO,
      },
    );
  }

  async getHistory(servicioId?: string) {
    const modelo = this.prisma.models.Ejecucion.where((job) =>
      job.estado.neq('omitted'),
    );
    const ejecuciones = await (
      servicioId ? modelo.where({ servicioId }) : modelo
    )
      .include('servicio', (servicio) => servicio.select('proveedor'))
      .orderBy((job) => job.creadoEn.desc())
      .limit(20)
      .all();
    // La fuente de una ejecución es el proveedor de su servicio.
    return ejecuciones.map(({ servicio, ...job }) => {
      const iniciadoEn = job.iniciadoEn
        ? timestampToDate(job.iniciadoEn)
        : null;
      const finalizadoEn = job.finalizadoEn
        ? timestampToDate(job.finalizadoEn)
        : null;
      return {
        ...job,
        proveedor: servicio?.proveedor ?? null,
        iniciadoEn,
        finalizadoEn,
        durationMs:
          iniciadoEn && finalizadoEn
            ? finalizadoEn.getTime() - iniciadoEn.getTime()
            : null,
      };
    });
  }

  async job(id: string) {
    const row = await this.prisma.models.Ejecucion.where({ id }).first();
    if (!row) throw new NotFoundException('Ejecución no encontrada');
    return row;
  }
  async eventos(id: string) {
    await this.job(id);
    const rows = await this.prisma.models.EventoEjecucion.where({
      ejecucionId: id,
    })
      .orderBy((e) => e.creadoEn.desc())
      .limit(100)
      .all();
    return rows.map((row) => ({
      ...row,
      creadoEn: timestampToDate(row.creadoEn).toISOString(),
    }));
  }
  async samples(id: string, intento?: number) {
    const job = await this.job(id);
    const servicio = await this.prisma.models.Servicio.first({
      id: job.servicioId,
    });
    const rows = await this.prisma.models.MuestraDescartada.where({
      ejecucionId: id,
      intento: intento ?? job.intento,
    })
      .orderBy((s) => s.numeroFila.asc())
      .limit(100)
      .all();
    return rows.map((row) => ({
      ...row,
      muestraOriginal:
        servicio?.proveedor === 'ANAC' ? '' : row.muestraOriginal,
      creadoEn: timestampToDate(row.creadoEn).toISOString(),
    }));
  }
  async retry(id: string, solicitanteId: string) {
    const job = await this.job(id);
    const servicio = await this.catalogos()
      .where({ id: job.servicioId })
      .first();
    if (!servicio || !job.instantaneaConfiguracion)
      throw new ConflictException(
        'Reintentá desde la administración del proveedor',
      );
    if (job.estado !== 'failed' && job.estado !== 'completed')
      throw new ConflictException('La ejecución todavía está activa');

    const resultado = await this.enqueue(
      servicio.entidadDestino as CatalogTarget,
      job.instantaneaConfiguracion as PipelineConfiguration,
      servicio.id,
      solicitanteId,
    );
    if (!resultado) throw new ConflictException('La ejecución cambió');
    return resultado;
  }

  async probe(dto: PipelineConnectionDto) {
    if (dto.tipoFuente !== 'http_stream')
      throw new BadRequestException('Solo se prueban conexiones por URL');
    const conexion = dto as ConexionHttp;
    const start = performance.now();
    let statusCode = 0,
      contentType = '';
    try {
      const fuente = await openCsvSource(conexion, 30);
      statusCode = fuente.statusCode ?? 0;
      contentType = String(fuente.headers['content-type'] ?? '');
      let bytes = 0;
      const sampleRows: Record<string, string>[] = [];
      const limit = new Transform({
        transform(chunk: Buffer, _encoding, callback) {
          bytes += chunk.length;
          callback(
            bytes > 1024 * 1024 ? new Error('probe limit') : null,
            chunk,
          );
        },
      });
      try {
        await proceso(
          fuente,
          limit,
          csv({
            headers: conexion.csvConCabecera ? undefined : false,
            separator: conexion.separadorCsv ?? ',',
            maxRowBytes: 1024 * 1024,
          }),
          async (rows: AsyncIterable<Record<string, string>>) => {
            for await (const row of rows) {
              sampleRows.push(redactSourceRow(row, conexion));
              if (sampleRows.length === 5) break;
            }
          },
        );
      } catch (error) {
        if (sampleRows.length !== 5) throw error;
      }
      return {
        success: true,
        statusCode,
        latencyMs: Math.round(performance.now() - start),
        contentType,
        sampleRows,
        detectedColumns: Object.keys(sampleRows[0] ?? {}),
      };
    } catch (error) {
      return {
        success: false,
        statusCode,
        latencyMs: Math.round(performance.now() - start),
        contentType,
        sampleRows: [],
        detectedColumns: [],
        mensajeError:
          error instanceof BadRequestException
            ? error.message
            : 'No fue posible leer una muestra CSV válida de la fuente autorizada',
      };
    }
  }
}

/** Copia profunda de lo que se persiste, para no guardar instancias de los DTO. */
function copiaConfiguracion(dto: CreatePipelineDto): PipelineConfiguration {
  return {
    conexion: {
      ...dto.conexion,
      headers: dto.conexion.headers?.map((h) => ({ ...h })) ?? [],
    } as PipelineConfiguration['conexion'],
    mapeoEsquema: dto.mapeoEsquema.map((r) => ({ ...r })),
    configuracionProgramacion: { ...dto.configuracionProgramacion },
  };
}
