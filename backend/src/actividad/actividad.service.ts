import { RETENCION_TRABAJO } from '../infrastructure/redis/redis.config.js';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import type { Readable } from 'node:stream';
import { timestampToJson } from '../infrastructure/postgres/timestamp.js';
import { validateSourceUrl } from '../adapters/http-source.js';
import {
  ANAC_HOST,
  descargarCsvAnac,
  leerMovimientosAnac,
} from '../adapters/anac/lectura-anac.js';
import {
  ActividadStore,
  type ConfiguracionAnac,
  type SnapshotAnac,
} from './infrastructure/actividad.store.js';
import type {
  ConfiguracionAnacDto,
  ConsultaActividadDto,
  CorrespondenciaAnacDto,
} from './actividad.dto.js';

@Injectable()
export class ActividadService implements OnModuleInit {
  constructor(
    private readonly store: ActividadStore,
    @InjectQueue('actividad-queue') private readonly queue: Queue,
  ) {}

  async onModuleInit() {
    await this.programar(await this.configuracion());
  }

  configuracion(): Promise<ConfiguracionAnac> {
    return this.store.configuracion();
  }

  async guardarConfiguracion(dto: ConfiguracionAnacDto) {
    this.validarFicha(dto.fichaUrl);
    await this.store.guardarConfiguracion(dto);
    await this.programar(dto);
    return dto;
  }

  private async programar(config: ConfiguracionAnac) {
    if (config.pausado) await this.queue.removeJobScheduler('ANAC');
    else
      await this.queue.upsertJobScheduler(
        'ANAC',
        { pattern: config.expresionCron, tz: 'UTC' },
        { name: 'anac-mensual', data: {} },
      );
  }

  private validarFicha(input: string) {
    const url = validateSourceUrl(input, [ANAC_HOST]);
    if (
      url.hostname !== ANAC_HOST ||
      !/^\/dataset\/[a-zA-Z0-9-]+\/(archivo|resource)\/[a-zA-Z0-9-]+\/?$/.test(
        url.pathname,
      )
    )
      throw new BadRequestException(
        'Se requiere la ficha oficial del recurso anual ANAC',
      );
    return url;
  }

  async ejecutar(periodo: string, solicitanteId?: string, programada = false) {
    const config = await this.configuracion();
    if (programada && config.pausado) return null;
    this.validarFicha(config.fichaUrl);
    return this.encolar(
      {
        conexion: { fichaUrl: config.fichaUrl, periodo },
        mapeoEsquema: [],
        configuracionProgramacion: { maximoReintentos: 2 },
      },
      solicitanteId,
    );
  }

  private async encolar(snapshot: SnapshotAnac, solicitanteId?: string) {
    const job = await this.store.crearEjecucion(snapshot, solicitanteId);
    try {
      await this.queue.add(
        'anac-importar',
        { ejecucionId: job.id },
        {
          jobId: job.id,
          attempts: 3,
          backoff: { type: 'exponential', delay: 2000 },
          ...RETENCION_TRABAJO,
        },
      );
    } catch {
      await this.store.marcarEncoladoFallido(
        job.id,
        'No fue posible encolar ANAC',
      );
      throw new BadRequestException('No fue posible encolar ANAC');
    }
    return { ejecucionId: job.id };
  }

  async reintentar(id: string, solicitanteId: string) {
    const job = await this.store.ejecucionAnac(id);
    if (!job) throw new NotFoundException('Ejecución ANAC inexistente');
    if (!['completed', 'failed'].includes(job.estado))
      throw new ConflictException('La ejecución todavía está activa');
    const snapshot = job.instantaneaConfiguracion as unknown as SnapshotAnac;
    this.validarFicha(snapshot.conexion.fichaUrl);
    return this.encolar(snapshot, solicitanteId);
  }

  descargar(fichaUrl: string) {
    this.validarFicha(fichaUrl);
    return descargarCsvAnac(fichaUrl);
  }

  async importar(
    fuente: Readable,
    periodo: string,
    ejecucionId: string,
    uri: string,
  ) {
    if (!/^(19|20)\d{2}-(0[1-9]|1[0-2])$/.test(periodo))
      throw new BadRequestException('Mes ANAC inválido');
    const job = await this.store.prepararRevision(periodo, ejecucionId, uri);
    if (!job) {
      fuente.destroy();
      return;
    }
    let processed = 0,
      discarded = 0;
    try {
      const { encabezadosValidos, diasObservados, checksum } =
        await leerMovimientosAnac(fuente, periodo, {
          alLote: async (lote) => {
            await this.store.guardarMovimientos(ejecucionId, lote);
            processed += lote.length;
          },
          alDescartar: async ({ numeroFila, motivo, fila }) => {
            discarded++;
            if (discarded <= 100)
              await this.store.registrarMuestraDescartada({
                ejecucionId,
                intento: job.intento,
                numeroFila,
                motivo,
                muestraOriginal: JSON.stringify(fila).slice(0, 4096),
              });
          },
        });
      if (!encabezadosValidos || !processed || discarded)
        throw new Error(
          discarded
            ? 'ANAC contiene filas rechazadas: se conserva la publicación anterior'
            : 'El CSV ANAC no contiene movimientos para el mes seleccionado',
        );
      const [year, month] = periodo.split('-').map(Number);
      const diasMes = new Date(Date.UTC(year, month, 0)).getUTCDate();
      // shortcut: coverage requires a record each day; verify counts against a manifest if ANAC publishes one.
      if (diasObservados !== diasMes)
        throw new Error('El CSV ANAC no abarca todo el mes seleccionado');
      await this.store.publicarRevision({
        periodo,
        ejecucionId,
        intento: job.intento,
        uri,
        checksum,
        filasProcesadas: processed,
      });
      return { processed, discarded, checksum };
    } catch (error) {
      await this.store.rechazarRevision(ejecucionId, processed, discarded);
      throw error;
    } finally {
      fuente.destroy();
    }
  }

  async consultar(dto: ConsultaActividadDto, conectividad = false) {
    const respuesta = {
      datos: [],
      total: 0,
      pagina: dto.pagina,
      limite: dto.limite,
      resumen: [],
      cobertura: null,
      fuente: 'ANAC — CC BY 4.0',
      metodologia:
        'Movimientos observados en UTC. La conectividad cuenta únicamente despegues.',
    };
    const lectura = await this.store.leerPublicacion(dto, conectividad);
    if (!lectura) return respuesta;

    const { revision, datos, grupos, totalConexiones } = lectura;
    const resumen = new Map<
      string,
      {
        clasificacion: string;
        movimientos: number;
        despegues: number;
        aterrizajes: number;
      }
    >();
    let movimientos = 0;
    for (const grupo of grupos) {
      const fila = resumen.get(grupo.clasificacion) ?? {
        clasificacion: grupo.clasificacion,
        movimientos: 0,
        despegues: 0,
        aterrizajes: 0,
      };
      movimientos += grupo.movimientos;
      fila.movimientos += grupo.movimientos;
      if (grupo.movimiento === 'DESPEGUE') fila.despegues += grupo.movimientos;
      else fila.aterrizajes += grupo.movimientos;
      resumen.set(grupo.clasificacion, fila);
    }
    return {
      ...respuesta,
      datos,
      total: conectividad ? (totalConexiones[0]?.total ?? 0) : movimientos,
      resumen: [...resumen.values()],
      cobertura: {
        revisionId: revision.id,
        periodo: revision.periodo,
        uri: revision.uri,
        checksum: revision.checksum,
        estado: revision.estado,
        filasProcesadas: revision.filasProcesadas,
        filasDescartadas: revision.filasDescartadas,
        actualizadoEn: timestampToJson(revision.actualizadoEn),
      },
    };
  }

  ejecuciones() {
    return this.store.ejecuciones();
  }

  async muestras(id: string, intento?: number) {
    const job = await this.store.ejecucionAnac(id);
    if (!job) throw new NotFoundException('Ejecución ANAC inexistente');
    return this.store.muestras(id, intento ?? job.intento);
  }

  revisiones(periodo: string) {
    return this.store.revisiones(periodo);
  }

  async correspondencias(dto: ConsultaActividadDto) {
    const { datos, total } = await this.store.correspondencias(dto);
    return { datos, total, pagina: dto.pagina, limite: dto.limite };
  }

  async resolver(dto: CorrespondenciaAnacDto) {
    const airport = await this.store.aeropuertoActivo(dto.aeropuertoId);
    if (!airport)
      throw new BadRequestException('Aeropuerto inexistente o archivado');
    await this.store.vincularIdentidad(dto.codigo, dto.aeropuertoId);
    return dto;
  }
}
