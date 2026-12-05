import { ahoraUtc } from '../../infrastructure/postgres/timestamp.js';
import {
  RETENCION_OAG,
  RETENCION_PERIODICA,
} from '../../infrastructure/redis/redis.config.js';
import { PROCESO_OAG_ID as PROCESO_ID } from '../infrastructure/cron-operaciones.js';
import {
  ResolverAlcanceOag,
  type ParametrosOag,
} from './resolver-alcance-oag.js';
import { serviciosDe } from '../../infrastructure/postgres/servicios.js';
import { configuracionDe } from '../../adapters/pipeline-configuration.js';
import {
  admitirDisparo,
  exigirIngestaDisponible,
  exigirServicioDisponible,
  type ServicioAdmitido,
} from '../infrastructure/admision-operaciones.js';
import {
  DisparoOmitido,
  type ProgramacionServicio,
} from '../infrastructure/programacion-servicio.js';
import { InjectQueue } from '@nestjs/bullmq';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { UnrecoverableError, type Job, type Queue } from 'bullmq';
import { PrismaService } from '../../infrastructure/postgres/prisma.service.js';
import {
  CredencialOagRechazada,
  FalloTransitorioOag,
  describirCausaOag,
  OAG_CLAVE_ENTORNO,
  OAG_ENDPOINT,
} from '../../adapters/oag/flight-info.js';

import { CargarOag } from '../application/oag/cargar-oag.js';
import { PublicacionOagStore } from '../infrastructure/publicacion-oag.store.js';
import {
  alcanceDe,
  FalloOag,
  type AlcanceOag,
  type CheckpointOag,
  type ProgresoOag,
} from '../application/oag/alcance-oag.js';
import { INTENTOS_OAG, OAG_QUEUE, type TrabajoOag } from './cola-oag.js';

@Injectable()
export class OagService implements OnModuleInit {
  private readonly logger = new Logger(OagService.name);

  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(OAG_QUEUE) private readonly queue: Queue<TrabajoOag>,
    private readonly config: ResolverAlcanceOag,
    private readonly carga: CargarOag,
    private readonly publicacion: PublicacionOagStore,
  ) {}

  async onModuleInit() {
    await this.queue.setGlobalConcurrency(1);
    await this.queue.upsertJobScheduler(
      'recuperar-oag',
      { every: 5000 },
      { name: 'recuperar', opts: RETENCION_PERIODICA },
    );
    await this.recuperar();
  }

  /** Ejecuciones de cualquier servicio OAG (el del sistema y los creados desde Servicios). */
  private serviciosOag() {
    return serviciosDe(this.prisma.db, 'OAG');
  }

  /** Alcance y pausa del servicio OAG del sistema, el que usan las cargas sin servicio propio. */
  private async sistema(): Promise<ParametrosOag & { pausado: boolean }> {
    const fila = await this.prisma.models.Servicio.first({ id: PROCESO_ID });
    if (!fila) return { pausado: true, periodo: '' };
    const conexion = configuracionDe(fila).conexion as unknown as ParametrosOag;
    return { ...conexion, pausado: fila.pausado };
  }

  async recuperar() {
    let cursor = '';
    for (;;) {
      const oag = await this.serviciosOag();
      const pendientes = await this.prisma.models.Ejecucion.where((row) =>
        row.servicioId.in(oag),
      )
        .where((row) => row.estado.in(['pending', 'running', 'ready']))
        .where((row) => row.id.gt(cursor))
        .orderBy((row) => row.id.asc())
        .limit(100)
        .all();
      for (const pendiente of pendientes) {
        if (pendiente.estado === 'ready') {
          try {
            await this.publicacion.publicar(pendiente.id, pendiente.intento);
          } catch (error) {
            await this.prisma.models.Ejecucion.where({
              id: pendiente.id,
              intento: pendiente.intento,
              estado: 'ready',
            }).update({
              mensajeError: 'OAG: publicación pendiente de reintento',
            });
            this.logger.error(`OAG ${pendiente.id}: falló la promoción`, error);
          }
          continue;
        }
        const job = await this.queue.getJob(pendiente.id);
        const estado = await job?.getState();
        if (!job && pendiente.intento < INTENTOS_OAG)
          await this.encolar(pendiente.id, INTENTOS_OAG - pendiente.intento);
        else if (!job || estado === 'failed' || estado === 'completed')
          await this.fallar(
            pendiente.id,
            pendiente.intento,
            'OAG se interrumpió. Podés reintentar la ejecución.',
            pendiente.filasTotales,
            pendiente.filasDescartadas,
          );
      }
      if (pendientes.length < 100) break;
      cursor = pendientes[pendientes.length - 1].id;
    }
  }

  async ejecutarTramo(
    {
      origenId,
      destinoId,
      periodo,
    }: { origenId: string; destinoId: string; periodo: string },
    solicitanteId: string,
  ) {
    if ((await this.sistema()).pausado)
      throw new ConflictException(
        'El servicio de carga por tramo está pausado',
      );
    const alcance = await this.config.resolverAlcance({
      origenId,
      destinoId,
      periodo,
    });
    return this.ejecutar(solicitanteId, alcance);
  }

  async ejecutar(
    solicitanteId?: string,
    alcanceAnterior?: AlcanceOag,
    reanudacion?: { pagina: CheckpointOag; iniciadoEn: string },
    autorizarCambioFuente: string[] = [],
    servicio?: ServicioAdmitido,
    programacionOriginal?: ProgramacionServicio,
  ) {
    const config = servicio ? undefined : await this.sistema();
    if (config?.pausado) throw new ConflictException('OAG pausado');
    if (!process.env[OAG_CLAVE_ENTORNO]?.trim())
      throw new ConflictException(
        'OAG no cuenta con una credencial configurada',
      );
    const parametros = alcanceAnterior ?? config;
    if (!parametros)
      throw new BadRequestException('Falta el alcance del tramo');
    const [alcance, ...otrosTramos] = alcanceAnterior
      ? await Promise.all(
          [alcanceAnterior, ...(alcanceAnterior.otrosTramos ?? [])].map(
            async ({
              origenId,
              destinoId,
              periodo,
              autorizarCambioFuente,
            }) => ({
              ...(await this.config.resolverAlcance(
                { origenId, destinoId, periodo },
                servicio?.disparo?.zonaHoraria ??
                  programacionOriginal?.zonaHoraria,
                programacionOriginal !== undefined,
              )),
              autorizarCambioFuente,
            }),
          ),
        )
      : await this.config.resolverTramos(parametros);
    if (
      reanudacion &&
      alcanceAnterior &&
      (alcance.origenCodigo !== alcanceAnterior.origenCodigo ||
        alcance.destinoCodigo !== alcanceAnterior.destinoCodigo ||
        alcance.tipoCodigo !== alcanceAnterior.tipoCodigo)
    )
      reanudacion = undefined;
    const ejecucion = await this.prisma.db.transaction(async (tx) => {
      const disparo = servicio?.disparo;
      if (servicio && disparo) {
        if (
          !(await admitirDisparo(tx, { ...servicio, disparo }, alcance.periodo))
        )
          return null;
      } else {
        await exigirIngestaDisponible(tx);
      }
      if (servicio && !disparo) {
        await exigirServicioDisponible(tx, servicio);
      } else if (!servicio) {
        const proceso = await tx.orm.public.Servicio.where({ id: PROCESO_ID })
          .select('pausado')
          .forUpdate()
          .first();
        if (!proceso || proceso.pausado)
          throw new ConflictException('OAG pausado');
      }
      const checkpoint =
        reanudacion &&
        !(await this.publicacion.hayPublicacionPosterior(
          tx,
          alcance,
          reanudacion.iniciadoEn,
        ))
          ? reanudacion.pagina
          : undefined;
      const record = await tx.orm.public.Ejecucion.create({
        estado: 'pending',
        solicitanteId: solicitanteId ?? null,
        servicioId: servicio?.id ?? PROCESO_ID,
        claveDisparo: disparo?.id ?? null,
        periodo: alcance.periodo,
        uriFuente: OAG_ENDPOINT,
        instantaneaConfiguracion: {
          conexion: {
            ...alcance,
            autorizarCambioFuente,
            ...(otrosTramos.length && {
              otrosTramos,
            }),
            ...(checkpoint && { checkpoint }),
          },
          mapeoEsquema: [],
          configuracionProgramacion: disparo ?? programacionOriginal ?? {},
        },
      });
      await tx.orm.public.EventoEjecucion.create({
        ejecucionId: record.id,
        nivel: 'info',
        mensaje: `Carga OAG solicitada para ${alcance.periodo}: ${alcance.origenCodigo} → ${alcance.destinoCodigo}${otrosTramos.length ? ` y ${otrosTramos.length} más` : ''}`,
      });
      return record;
    });
    if (!ejecucion) throw new DisparoOmitido();
    try {
      await this.encolar(ejecucion.id);
    } catch {
      this.logger.warn(
        `OAG ${ejecucion.id}: encolado pendiente de recuperación`,
      );
    }
    return { ejecucionId: ejecucion.id };
  }

  private encolar(ejecucionId: string, attempts = INTENTOS_OAG) {
    return this.queue.add(
      'mes',
      { ejecucionId },
      {
        jobId: ejecucionId,
        attempts,
        backoff: { type: 'oag' },
        ...RETENCION_OAG,
      },
    );
  }

  async ejecuciones() {
    const oag = await this.serviciosOag();
    const rows = await this.prisma.models.Ejecucion.where((row) =>
      row.servicioId.in(oag),
    )
      .where((row) => row.estado.neq('omitted'))
      .orderBy((row) => row.creadoEn.desc())
      .limit(20)
      .all();
    return rows.map((row) => ({
      ...row,
      ...alcanceDe(row.instantaneaConfiguracion),
    }));
  }

  async reintentar(id: string, solicitanteId?: string) {
    const oag = await this.serviciosOag();
    const ejecucion = await this.prisma.models.Ejecucion.where({ id })
      .where((row) => row.servicioId.in(oag))
      .first();
    if (!ejecucion) throw new NotFoundException('Ejecución OAG inexistente');
    if (!['failed', 'completed'].includes(ejecucion.estado))
      throw new ConflictException('La ejecución sigue activa');
    const original = alcanceDe(ejecucion.instantaneaConfiguracion);
    if (!original) throw new BadRequestException('Falta el alcance del tramo');
    const alcance = {
      ...original,
      otrosTramos: original.otrosTramos?.map((tramo) => ({
        ...tramo,
        autorizarCambioFuente: [],
      })),
    };
    const proceso = await this.prisma.models.Servicio.first({
      id: ejecucion.servicioId,
    });
    const servicio = proceso && {
      id: proceso.id,
      actualizadoEn: proceso.actualizadoEn,
    };
    const trabajo =
      ejecucion.estado === 'failed' ? await this.queue.getJob(id) : undefined;
    if ((trabajo?.data.reintentarDesde ?? 0) > Date.now())
      throw new ConflictException(
        'OAG todavía solicita esperar antes de reintentar',
      );
    const checkpoint = trabajo?.data.avance?.pagina ?? trabajo?.data.checkpoint;
    const reanudacion =
      checkpoint && !alcance.otrosTramos?.length && ejecucion.iniciadoEn
        ? { pagina: checkpoint, iniciadoEn: ejecucion.iniciadoEn }
        : undefined;
    return this.ejecutar(
      solicitanteId,
      alcance,
      reanudacion,
      [],
      servicio ?? undefined,
      (
        ejecucion.instantaneaConfiguracion as {
          configuracionProgramacion?: ProgramacionServicio;
        }
      ).configuracionProgramacion ?? {},
    );
  }

  async importar(trabajo: Job<TrabajoOag>) {
    const id = trabajo.data.ejecucionId;
    const oag = await this.serviciosOag();
    const anterior = await this.prisma.models.Ejecucion.where({ id })
      .where((row) => row.servicioId.in(oag))
      .first();
    if (
      !anterior ||
      anterior.intento >= INTENTOS_OAG ||
      !['pending', 'running'].includes(anterior.estado)
    )
      return;
    const intento = anterior.intento + 1;
    const ejecucion = await this.prisma.models.Ejecucion.where({
      id,
      intento: anterior.intento,
      estado: anterior.estado,
    }).update({
      estado: 'running',
      intento,
      iniciadoEn: anterior.iniciadoEn ?? ahoraUtc(),
      mensajeError: null,
    });
    if (!ejecucion) return;

    const progreso: ProgresoOag = { total: 0, descartadas: 0, paginas: 0 };
    try {
      if (ejecucion.servicioId === PROCESO_ID && (await this.sistema()).pausado)
        throw new FalloOag('OAG pausado');
      const alcance = alcanceDe(ejecucion.instantaneaConfiguracion);
      if (!alcance) throw new FalloOag('Falta el alcance del tramo');

      const { avance, checkpoint } = trabajo.data;
      await this.carga.ejecutar(id, intento, alcance, progreso, {
        anterior:
          avance ??
          (checkpoint && {
            preparados: [],
            progreso: { ...progreso },
            pagina: checkpoint,
          }),
        guardar: (avance) => trabajo.updateData({ ejecucionId: id, avance }),
      });
    } catch (error) {
      if (error instanceof FalloTransitorioOag) {
        // El mensaje público es genérico: la causa solo queda en el log.
        this.logger.warn(
          `OAG ${id}, intento ${intento}: ${error.message} [${describirCausaOag(error) || 'sin causa'}]`,
        );
        await trabajo.updateData({
          ...trabajo.data,
          reintentarDesde: error.reintentarDesde,
        });
        if (
          intento < INTENTOS_OAG &&
          trabajo.attemptsMade + 1 < (trabajo.opts.attempts ?? 1)
        )
          throw error;
      }
      const mensaje =
        error instanceof FalloOag
          ? error.message
          : 'No se pudo publicar la ejecución OAG';
      this.logger.warn(`OAG ${id}, intento ${intento}: ${mensaje}`);
      await this.fallar(
        id,
        intento,
        mensaje,
        progreso.total,
        progreso.descartadas,
        // Sin credencial válida, el servicio se pausa; la reconciliación quita su cron.
        error instanceof CredencialOagRechazada
          ? ejecucion.servicioId
          : undefined,
      );
      throw new UnrecoverableError(mensaje);
    }
  }

  private async fallar(
    id: string,
    intento: number,
    mensaje: string,
    filasTotales: number,
    filasDescartadas: number,
    pausarProceso?: string,
  ) {
    await this.prisma.db.transaction(async (tx) => {
      const ejecucion = await tx.orm.public.Ejecucion.where({
        id,
        intento,
      })
        .where((row) => row.estado.in(['pending', 'running']))
        .update({
          estado: 'failed',
          finalizadoEn: intento ? ahoraUtc() : null,
          mensajeError: mensaje,
          filasTotales,
          filasDescartadas,
        });
      if (ejecucion) {
        if (pausarProceso)
          await tx.orm.public.Servicio.where({ id: pausarProceso }).update({
            pausado: true,
          });
        await tx.orm.public.EventoEjecucion.create({
          ejecucionId: id,
          intento,
          nivel: 'error',
          mensaje,
        });
      }
    });
  }
}
