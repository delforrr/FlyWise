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
  mesCalendarioAnterior,
  registrarDisparo,
  validarProgramacion,
  type DisparoServicio,
  type ProgramacionServicio,
} from '../ingestion/infrastructure/programacion-servicio.js';
import { PROCESO_OAG_ID } from '../ingestion/infrastructure/cron-operaciones.js';
import { exigirServicioDisponible } from '../ingestion/infrastructure/admision-operaciones.js';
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
import { OPENFLIGHTS_COLUMNS, OPENFLIGHTS_FILES } from '../adapters/catalog.js';
import { borrarCarga, type ArchivoSubido } from './cargas-archivo.js';
import {
  uriFuenteDe,
  type ConexionHttp,
  type PipelineConfiguration,
  type PipelineConnectionConfig,
} from '../adapters/pipeline-configuration.js';

export const CARGA_LOCAL_RETIRADA =
  'La carga local fue retirada. Ejecutá un proceso de catálogo configurado.';

const FUENTES_LOCALES = ['all', 'countries', 'airports', 'airlines', 'routes'];

@Injectable()
export class PipelinesService implements OnModuleInit {
  private readonly logger = new Logger(PipelinesService.name);
  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue('etl-queue') private readonly queue: Queue,
  ) {}

  async onModuleInit() {
    await this.queue.setGlobalConcurrency(1);
    const defaults = (
      ['paises', 'aeropuertos', 'aerolineas', 'rutas'] as const
    ).map((dataset, index) => ({
      id: `00000000-0000-4000-8000-00000000000${index + 1}`,
      nombre: `OpenFlights: ${dataset}`,
      nombreConjunto: dataset,
      descripcion:
        'Catálogo OpenFlights; rutas históricas, sin información OTP.',
      entidadDestino: dataset,
      esSistema: true,
      pausado: false,
      conexion: {
        tipoFuente: 'http_stream',
        urlEndpoint: `https://raw.githubusercontent.com/jpatokal/openflights/master/data/${OPENFLIGHTS_FILES[dataset]}`,
        metodoHttp: 'GET',
        formatoDatos: 'csv',
        csvConCabecera: false,
        separadorCsv: ',',
      },
      mapeoEsquema: OPENFLIGHTS_COLUMNS[dataset].flatMap(
        (campoDestino, position) =>
          campoDestino.startsWith('_')
            ? []
            : [{ columnaOrigen: String(position), campoDestino }],
      ),
      configuracionProgramacion: {
        expresionCron: '',
        tamanoLote: 2000,
        tiempoLimiteSegundos: 300,
        maximoReintentos: 2,
      },
    }));
    await this.prisma.models.ProcesoEtl.createAndCount(defaults, {
      onConflict: 'skip',
    });
    await this.prisma.models.ProcesoEtl.createAndCount(
      (['paises', 'aeropuertos'] as const).map((dataset, index) => ({
        id: `00000000-0000-4000-8000-00000000001${index}`,
        nombre: `OurAirports: ${dataset}`,
        nombreConjunto: dataset,
        descripcion:
          'Catálogo geográfico OurAirports; importar países primero.',
        entidadDestino: dataset,
        esSistema: true,
        pausado: true,
        conexion: {
          tipoFuente: 'http_stream',
          proveedor: 'ourairports',
          metodoHttp: 'GET',
          formatoDatos: 'csv',
          csvConCabecera: true,
          urlEndpoint: `https://davidmegginson.github.io/ourairports-data/${dataset === 'paises' ? 'countries' : 'airports'}.csv`,
        },
        mapeoEsquema: [],
        configuracionProgramacion: {
          expresionCron: index === 0 ? '0 3 * * *' : '30 3 * * *',
          tamanoLote: 2000,
          tiempoLimiteSegundos: 300,
          maximoReintentos: 2,
        },
      })),
      { onConflict: 'skip' },
    );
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
      const servicios = await this.prisma.models.ProcesoEtl.where((row) =>
        row.id.gt(cursor),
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
    let cursor = '';
    for (;;) {
      const rows = await this.prisma.models.EjecucionEtl.where((row) =>
        and(
          row.id.gt(cursor),
          row.estado.in(['pending', 'running']),
          row.fuente.in([...CATALOG_TARGETS, ...FUENTES_LOCALES]),
        ),
      )
        .select(
          'id',
          'intento',
          'estado',
          'fuente',
          'iniciadoEn',
          'instantaneaConfiguracion',
        )
        .orderBy((row) => row.id.asc())
        .limit(100)
        .all();
      for (const row of rows) {
        if (!row.instantaneaConfiguracion) {
          await this.cerrarCargaLocal(row);
          continue;
        }
        const { id, intento } = row;
        const job = await this.queue.getJob(id);
        const estado = await job?.getState();
        if (job && estado !== 'failed' && estado !== 'completed') continue;
        if (!job) {
          const config = await this.validateConfiguration(
            row.fuente,
            row.instantaneaConfiguracion,
          ).catch((error: unknown) => {
            if (!(error instanceof BadRequestException)) throw error;
            return null;
          });
          if (
            config &&
            intento <= config.configuracionProgramacion.maximoReintentos
          ) {
            await this.encolarCatalogo(id, row.fuente, config, intento);
            continue;
          }
        }
        const mensaje =
          job?.failedReason === 'Postgres client is closed'
            ? 'La conexión con PostgreSQL se cerró durante la ingesta. Podés reintentar.'
            : 'La cola agotó los intentos de ingesta. Podés reintentar.';
        await this.prisma.db.transaction(async (tx) => {
          const execution = await tx.orm.public.EjecucionEtl.where({
            id,
            intento,
            estado: row.estado,
          }).update({
            estado: 'failed',
            finalizadoEn: row.iniciadoEn ? ahoraUtc() : null,
            mensajeError: mensaje,
          });
          if (execution)
            await tx.orm.public.EventoEjecucionEtl.create({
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

  async cerrarCargaLocal({
    id,
    intento,
    iniciadoEn,
  }: {
    id: string;
    intento: number;
    iniciadoEn: string | null;
  }) {
    await this.prisma.db.transaction(async (tx) => {
      const activa = await tx.orm.public.EjecucionEtl.where({ id })
        .select('estado', 'intento', 'instantaneaConfiguracion')
        .forUpdate()
        .first();
      if (
        !activa ||
        activa.intento !== intento ||
        activa.instantaneaConfiguracion ||
        !['pending', 'running'].includes(activa.estado)
      )
        return;
      const execution = await tx.orm.public.EjecucionEtl.where({
        id,
        intento,
        estado: activa.estado,
        instantaneaConfiguracion: null,
      }).update({
        estado: 'failed',
        finalizadoEn: iniciadoEn ? ahoraUtc() : null,
        mensajeError: CARGA_LOCAL_RETIRADA,
      });
      if (execution) {
        await tx.orm.public.EventoEjecucionEtl.create({
          ejecucionId: id,
          intento,
          nivel: 'error',
          mensaje: CARGA_LOCAL_RETIRADA,
        });
      }
    });
  }

  list() {
    return this.prisma.models.ProcesoEtl.where({ archivadoEn: null })
      .where((row) =>
        row.entidadDestino.in(['paises', 'aerolineas', 'aeropuertos', 'rutas']),
      )
      .orderBy((p) => p.creadoEn.desc())
      .limit(1000)
      .all();
  }

  async find(id: string) {
    const row = await this.prisma.models.ProcesoEtl.where({
      id,
      archivadoEn: null,
    })
      .where((proceso) =>
        proceso.entidadDestino.in([
          'paises',
          'aerolineas',
          'aeropuertos',
          'rutas',
        ]),
      )
      .first();
    if (!row) throw new NotFoundException('Pipeline no encontrado');
    return row;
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
      conexion: dto.conexion as PipelineConnectionConfig,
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
      sourceHeaders(dto.conexion as PipelineConnectionConfig);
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
    const fields = dto.mapeoEsquema.map((rule) => rule.campoDestino);
    if (
      new Set(fields).size !== fields.length ||
      fields.some(
        (campo) => !CATALOG_FIELDS[dto.entidadDestino].includes(campo),
      )
    )
      throw new BadRequestException(
        'Mapeo duplicado o campo de destino desconocido',
      );
    const required: Record<CatalogTarget, string[]> = {
      paises: ['nombre'],
      aeropuertos: ['idOpenflights', 'nombre', 'latitud', 'longitud'],
      aerolineas: ['idOpenflights', 'nombre'],
      rutas: ['escalas'],
    };
    if (required[dto.entidadDestino].some((campo) => !fields.includes(campo)))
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
      const row = await tx.orm.public.ProcesoEtl.where({ id })
        .forUpdate()
        .first();
      const actual = await this.queue.getJobScheduler(id);
      const plan = row?.configuracionProgramacion as
        ProgramacionServicio | undefined;
      const { expresionCron, zonaHoraria = 'UTC' } = plan ?? {};
      if (
        !row ||
        row.pausado ||
        row.archivadoEn ||
        !expresionCron ||
        (id === PROCESO_OAG_ID && !plan?.zonaHoraria)
      ) {
        if (actual) await this.queue.removeJobScheduler(id);
        return;
      }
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
    const row = await this.prisma.models.ProcesoEtl.create({
      ...dto,
      pausado: true,
      descripcion: dto.descripcion ?? '',
      conexion: {
        ...dto.conexion,
        headers: dto.conexion.headers?.map((h) => ({ ...h })) ?? [],
      },
      mapeoEsquema: dto.mapeoEsquema.map((r) => ({ ...r })),
      configuracionProgramacion: { ...dto.configuracionProgramacion },
    });
    return row;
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
        nombreConjunto: row.nombreConjunto,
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
    const saved = await this.prisma.models.ProcesoEtl.where({
      id,
      archivadoEn: null,
    }).update({
      nombre: patch.nombre === undefined ? undefined : dto.nombre,
      nombreConjunto:
        patch.nombreConjunto === undefined ? undefined : dto.nombreConjunto,
      descripcion:
        patch.descripcion === undefined ? undefined : dto.descripcion,
      entidadDestino: patch.entidadDestino,
      pausado: patch.pausado,
      ...(patch.conexion && {
        conexion: {
          ...dto.conexion,
          headers: dto.conexion.headers?.map((h) => ({ ...h })) ?? [],
        },
      }),
      ...(patch.mapeoEsquema && {
        mapeoEsquema: dto.mapeoEsquema.map((r) => ({ ...r })),
      }),
      ...(patch.configuracionProgramacion && {
        configuracionProgramacion: { ...dto.configuracionProgramacion },
      }),
    });
    if (!saved) throw new NotFoundException('Pipeline no encontrado');
    await this.sincronizarProgramacion(id);
    return saved;
  }

  async archive(id: string) {
    const row = await this.find(id);
    if (row.esSistema)
      throw new BadRequestException(
        'Los pipelines de sistema no pueden archivarse',
      );
    const saved = await this.prisma.models.ProcesoEtl.where({ id }).update({
      archivadoEn: ahoraUtc(),
      pausado: true,
    });
    if (!saved) throw new NotFoundException('Pipeline no encontrado');
    await this.sincronizarProgramacion(id);
    return saved;
  }

  async run(id: string, solicitanteId?: string, disparo?: DisparoServicio) {
    const row = await this.find(id).catch((error: unknown) => {
      if (disparo && error instanceof NotFoundException) return null;
      throw error;
    });
    if (!row || (disparo && !coincideProgramacion(row, disparo))) return null;
    if (row.pausado) {
      if (disparo) return null;
      throw new ConflictException('Pipeline pausado');
    }
    const configuration = {
      conexion: row.conexion,
      mapeoEsquema: row.mapeoEsquema,
      configuracionProgramacion: row.configuracionProgramacion,
    } as PipelineConfiguration;
    if (configuration.conexion.tipoFuente === 'archivo')
      throw new BadRequestException(
        'Este servicio se carga con un archivo. Subilo para ejecutarlo.',
      );
    return this.enqueue(
      row.entidadDestino,
      configuration,
      row.id,
      solicitanteId,
      disparo,
    );
  }

  /** Ejecuta un servicio de tipo archivo con el archivo recién subido; si no se admite, lo borra. */
  async runArchivo(id: string, archivo: ArchivoSubido, solicitanteId: string) {
    try {
      const row = await this.find(id);
      const conexion = row.conexion as PipelineConnectionConfig;
      if (conexion.tipoFuente !== 'archivo')
        throw new BadRequestException('Este servicio no se carga con archivos');
      if (row.pausado) throw new ConflictException('Pipeline pausado');
      const resultado = await this.enqueue(
        row.entidadDestino,
        {
          conexion: {
            ...conexion,
            archivoId: archivo.filename,
            nombreArchivo: archivo.originalname.slice(0, 255),
          },
          mapeoEsquema: row.mapeoEsquema,
          configuracionProgramacion: row.configuracionProgramacion,
        } as PipelineConfiguration,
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
    fuente: string,
    configuration: PipelineConfiguration,
    procesoId?: string,
    solicitanteId?: string,
    disparo?: DisparoServicio,
  ) {
    configuration = await this.validateConfiguration(fuente, configuration);
    const datos = {
      fuente,
      procesoId,
      solicitanteId,
      instantaneaConfiguracion: configuration,
      estado: 'pending',
      uriFuente: uriFuenteDe(configuration.conexion),
    };
    const record =
      disparo && procesoId
        ? await this.prisma.db.transaction(async (tx) => {
            const fila = await exigirServicioDisponible(tx, {
              id: procesoId,
              actualizadoEn: disparo.revision,
            });
            if (!coincideProgramacion(fila, disparo)) return null;
            const registrado = await registrarDisparo(
              tx,
              procesoId,
              disparo.id,
              mesCalendarioAnterior(disparo.zonaHoraria),
            );
            return registrado ? tx.orm.public.EjecucionEtl.create(datos) : null;
          })
        : await this.prisma.models.EjecucionEtl.create(datos);
    if (!record) return null;
    try {
      await this.encolarCatalogo(record.id, fuente, configuration);
    } catch {
      this.logger.warn(
        `Catálogo ${record.id}: encolado pendiente de recuperación`,
      );
    }
    return { ejecucionId: record.id };
  }

  private encolarCatalogo(
    id: string,
    fuente: string,
    config: PipelineConfiguration,
    intentoBase = 0,
  ) {
    return this.queue.add(
      'process-dataset',
      { jobId: id, dataset: fuente, intentoBase },
      {
        jobId: id,
        attempts:
          config.configuracionProgramacion.maximoReintentos + 1 - intentoBase,
        backoff: { type: 'exponential', delay: 2000 },
        ...RETENCION_TRABAJO,
      },
    );
  }

  async getHistory(procesoId?: string) {
    const modelo = this.prisma.models.EjecucionEtl;
    const ejecuciones = await (procesoId ? modelo.where({ procesoId }) : modelo)
      .orderBy((job) => job.iniciadoEn.desc())
      .limit(20)
      .all();
    return ejecuciones.map((job) => {
      const iniciadoEn = job.iniciadoEn
        ? timestampToDate(job.iniciadoEn)
        : null;
      const finalizadoEn = job.finalizadoEn
        ? timestampToDate(job.finalizadoEn)
        : null;
      return {
        ...job,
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
    const row = await this.prisma.models.EjecucionEtl.where({ id }).first();
    if (!row) throw new NotFoundException('Ejecución no encontrada');
    return row;
  }
  async eventos(id: string) {
    await this.job(id);
    const rows = await this.prisma.models.EventoEjecucionEtl.where({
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
    const rows = await this.prisma.models.MuestraDescartadaEtl.where({
      ejecucionId: id,
      intento: intento ?? job.intento,
    })
      .orderBy((s) => s.numeroFila.asc())
      .limit(100)
      .all();
    return rows.map((row) => ({
      ...row,
      muestraOriginal: job.fuente === 'ANAC' ? '' : row.muestraOriginal,
      creadoEn: timestampToDate(row.creadoEn).toISOString(),
    }));
  }
  async retry(id: string, solicitanteId: string) {
    const job = await this.job(id);
    if (job.fuente === 'OAG')
      throw new ConflictException('Reintentá desde la administración de OAG');
    if (!job.instantaneaConfiguracion)
      throw new ConflictException(CARGA_LOCAL_RETIRADA);
    if (job.estado !== 'failed' && job.estado !== 'completed')
      throw new ConflictException('La ejecución todavía está activa');

    const resultado = await this.enqueue(
      job.fuente,
      job.instantaneaConfiguracion as PipelineConfiguration,
      job.procesoId ?? undefined,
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
