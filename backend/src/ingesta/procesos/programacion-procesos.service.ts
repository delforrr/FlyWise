import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { RETENCION_TRABAJO } from '../../infraestructura/redis/redis.config.js';
import { validarProgramacion } from '../servicios/programacion-servicio.js';
import { ColaProcesos } from './cola-procesos.js';
import { CATALOG_TARGETS } from './dto/proceso.dto.js';
import { TRABAJO_PROCESO } from './procesos.constants.js';
import { ServiciosRepository } from './servicios.repository.js';

// ANAC y EUROCONTROL programan sus propias colas; este planificador cubre catálogos y operaciones.
const PROGRAMABLES = [...CATALOG_TARGETS, 'otp_metrics' as const];
const esProgramable = (entidad: string) =>
  (PROGRAMABLES as readonly string[]).includes(entidad);

interface FilaProgramable {
  pausado: boolean;
  archivadoEn: string | null;
  expresionCron: string;
  zonaHoraria: string;
  entidadDestino: string;
  actualizadoEn: string;
}

type PlanProgramacion = ReturnType<ProgramacionProcesos['planDe']>;

/** Mantiene en Redis el cron de cada servicio de catálogo y de operaciones. */
@Injectable()
export class ProgramacionProcesos {
  private readonly logger = new Logger(ProgramacionProcesos.name);

  constructor(
    private readonly servicios: ServiciosRepository,
    private readonly cola: ColaProcesos,
  ) {}

  /** Reconcilia la programación de todos los servicios programables, por páginas. */
  async reconciliarTodas() {
    let cursor = '';
    for (;;) {
      const { ids, hayMas } = await this.servicios.idsDeEntidadesDesde(
        PROGRAMABLES,
        cursor,
      );
      for (const id of ids) await this.reconciliar(id);
      if (!hayMas) break;
      cursor = ids[ids.length - 1];
    }
  }

  /**
   * Calcula la programación con la fila bloqueada y la aplica en Redis después
   * del commit, para no sostener el bloqueo durante una llamada de red. Si Redis
   * falla, la recuperación periódica vuelve a reconciliar.
   */
  async reconciliar(id: string) {
    const plan = await this.servicios.conFilaBloqueada(id, (row) =>
      this.planDe(id, row),
    );
    await this.aplicar(id, plan);
  }

  async sincronizar(id: string) {
    try {
      await this.reconciliar(id);
    } catch (error) {
      this.logger.warn(
        `Servicio ${id}: sincronización de programación pendiente de recuperación`,
      );
      this.logger.warn(error);
    }
  }

  /** Programación que el servicio debería tener en Redis; null si ninguna. */
  private planDe(id: string, row: FilaProgramable | null) {
    if (!row || !debeProgramarse(row)) return null;
    const { expresionCron, zonaHoraria } = row;
    try {
      validarProgramacion({ expresionCron, zonaHoraria });
    } catch (error) {
      if (!(error instanceof BadRequestException)) throw error;
      this.logger.warn(`Servicio ${id}: programación inválida`);
      return null;
    }
    return {
      plan: { expresionCron, zonaHoraria, revision: row.actualizadoEn },
      operaciones: row.entidadDestino === 'otp_metrics',
    };
  }

  private async aplicar(id: string, programacion: PlanProgramacion) {
    const queue = this.cola.queue;
    const actual = await queue.getJobScheduler(id);
    if (!programacion) {
      if (actual) await queue.removeJobScheduler(id);
      return;
    }
    const { plan, operaciones } = programacion;
    if (yaProgramado(actual, plan)) return;
    await queue.upsertJobScheduler(
      id,
      { pattern: plan.expresionCron, tz: plan.zonaHoraria },
      {
        name: TRABAJO_PROCESO.disparoProgramado,
        data: { pipelineId: id, plan, operaciones },
        opts: RETENCION_TRABAJO,
      },
    );
  }
}

type JobScheduler = Awaited<ReturnType<Queue['getJobScheduler']>>;

/** El cron de Redis ya tiene el patrón, la zona y la revisión del servicio. */
function yaProgramado(
  actual: JobScheduler,
  plan: NonNullable<PlanProgramacion>['plan'],
) {
  const template = actual?.template?.data as { plan?: typeof plan } | undefined;
  return (
    actual?.pattern === plan.expresionCron &&
    actual.tz === plan.zonaHoraria &&
    template?.plan?.revision === plan.revision
  );
}

function debeProgramarse(row: FilaProgramable) {
  return (
    !row.pausado &&
    !row.archivadoEn &&
    !!row.expresionCron &&
    esProgramable(row.entidadDestino)
  );
}
