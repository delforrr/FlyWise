import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { encolarORecuperar } from '../../ingesta/ejecuciones/encolado.js';
import { EjecucionesRepository } from '../../ingesta/ejecuciones/ejecuciones.repository.js';
import type { ServicioAdmitido } from '../../ingesta/servicios/admision-operaciones.js';
import {
  DisparoOmitido,
  type ProgramacionServicio,
} from '../../ingesta/servicios/programacion-servicio.js';
import { SERVICIO_BTS_ID } from '../../ingesta/servicios/servicios.constants.js';
import {
  esPeriodo,
  mesCalendarioAnterior,
} from '../../operaciones/dominio/periodos.js';
import type { PoblacionBtsDto } from '../../operaciones/otp/dto/poblacion-bts.dto.js';
import { ColaBts } from './cola-bts.js';
import {
  EjecucionesBtsRepository,
  type NuevaEjecucionBts,
} from './infraestructura/ejecuciones-bts.repository.js';
import { periodoDe } from './periodo-bts.js';

/** De dónde viene la solicitud: un servicio configurado, con su programación original. */
export interface OrigenBts {
  servicio?: ServicioAdmitido;
  programacionOriginal?: ProgramacionServicio;
}

/** Solicitud, reintento y consulta de las ejecuciones BTS. */
@Injectable()
export class EjecucionesBts {
  private readonly logger = new Logger(EjecucionesBts.name);

  constructor(
    private readonly cola: ColaBts,
    private readonly registro: EjecucionesRepository,
    private readonly ejecuciones: EjecucionesBtsRepository,
  ) {}

  async ejecutar(
    periodo: string | undefined,
    solicitanteId?: string,
    autorizarCambioFuente: PoblacionBtsDto[] = [],
    origen: OrigenBts = {},
  ) {
    const { servicio } = origen;
    const mes = exigirMesFinalizado(periodo, zonaHorariaDe(origen));
    if (!servicio) await this.ejecuciones.asegurarServicio();
    const datos = nuevaEjecucion(
      mes,
      solicitanteId,
      autorizarCambioFuente,
      origen,
    );
    const record = await this.ejecuciones.registrarSolicitud(
      servicio,
      mes,
      datos,
    );
    if (!record) throw new DisparoOmitido();
    await encolarORecuperar(this.logger, `BTS ${record.id}`, () =>
      this.cola.encolar(record.id, mes),
    );
    return { ejecucionId: record.id };
  }

  async reintentar(id: string, solicitanteId?: string) {
    const job = await this.buscar(id);
    if (!job) throw new NotFoundException('Ejecución BTS inexistente');
    if (
      job.estado !== 'failed' &&
      !(job.estado === 'completed' && job.filasDescartadas > 0)
    )
      throw new ConflictException(
        'Sólo se reintentan ejecuciones fallidas o parciales',
      );
    const periodo = periodoDe(job);
    if (!periodo)
      throw new BadRequestException('La ejecución no conserva su mes');
    const proceso =
      job.servicioId === SERVICIO_BTS_ID
        ? null
        : await this.ejecuciones.buscarServicio(job.servicioId);
    return this.ejecutar(periodo, solicitanteId, [], {
      servicio: proceso
        ? { id: proceso.id, actualizadoEn: proceso.actualizadoEn }
        : undefined,
      programacionOriginal: programacionOriginalDe(job),
    });
  }

  /** Ejecución BTS (de cualquier servicio BTS) o null. */
  buscar(id: string) {
    return this.ejecuciones.buscarEjecucion(id);
  }

  async listar() {
    const rows = await this.registro.recientes(
      await this.ejecuciones.idsServicios(),
    );
    return rows.map((row) => ({ ...row, periodo: periodoDe(row) }));
  }

  async descartes(id: string, intento?: number) {
    const job = await this.buscar(id);
    if (!job) throw new NotFoundException('Ejecución BTS inexistente');
    return this.registro.muestras(id, intento ?? job.intento);
  }
}

function zonaHorariaDe({ servicio, programacionOriginal }: OrigenBts) {
  return (
    servicio?.disparo?.zonaHoraria ?? programacionOriginal?.zonaHoraria ?? 'UTC'
  );
}

function nuevaEjecucion(
  periodo: string,
  solicitanteId: string | undefined,
  autorizadas: PoblacionBtsDto[],
  { servicio, programacionOriginal }: OrigenBts,
): NuevaEjecucionBts {
  return {
    periodo,
    servicioId: servicio?.id ?? SERVICIO_BTS_ID,
    disparoId: servicio?.disparo?.id ?? null,
    solicitanteId: solicitanteId ?? null,
    autorizadas,
    programacion: servicio?.disparo ?? programacionOriginal ?? null,
  };
}

function exigirMesFinalizado(periodo: string | undefined, zonaHoraria: string) {
  if (!periodo || !esPeriodo(periodo))
    throw new BadRequestException('Selecciona un mes');
  if (periodo > mesCalendarioAnterior(zonaHoraria))
    throw new BadRequestException('Seleccioná un mes finalizado');
  return periodo;
}

function programacionOriginalDe(job: { instantaneaConfiguracion: unknown }) {
  const { instantaneaConfiguracion } = job;
  if (!instantaneaConfiguracion || typeof instantaneaConfiguracion !== 'object')
    return undefined;
  return (
    instantaneaConfiguracion as {
      configuracionProgramacion?: ProgramacionServicio;
    }
  ).configuracionProgramacion;
}
