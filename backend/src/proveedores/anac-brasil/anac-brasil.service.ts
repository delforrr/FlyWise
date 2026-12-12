import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import { ejecutaWorker } from '../../config/rol.js';
import { encolarORecuperar } from '../../ingesta/ejecuciones/encolado.js';
import { EjecucionesRepository } from '../../ingesta/ejecuciones/ejecuciones.repository.js';
import type { ServicioAdmitido } from '../../ingesta/servicios/admision-operaciones.js';
import {
  DisparoOmitido,
  type ProgramacionServicio,
} from '../../ingesta/servicios/programacion-servicio.js';
import { SERVICIO_ANAC_BRASIL_ID } from '../../ingesta/servicios/servicios.constants.js';
import {
  esPeriodo,
  mesCalendarioAnterior,
} from '../../operaciones/dominio/periodos.js';
import { aCargaDto, type CargaDto } from '../comun/carga.dto.js';
import type { EstadoFuenteDto } from '../comun/estado-fuente.dto.js';
import { PRIMER_PERIODO_VRA } from './adaptador/operacion-vra.js';
import { ColaAnacBrasil } from './cola-anac-brasil.js';
import {
  EjecucionesAnacBrasilRepository,
  type NuevaEjecucionVra,
} from './infraestructura/ejecuciones-anac-brasil.repository.js';
import { RecuperacionAnacBrasil } from './recuperacion-anac-brasil.service.js';

/** De dónde viene la solicitud: un servicio configurado, con su programación original. */
export interface OrigenVra {
  servicio?: ServicioAdmitido;
  programacionOriginal?: ProgramacionServicio;
}

/** Solicitud, reintento y consulta de las cargas de ANAC Brasil (VRA). */
@Injectable()
export class AnacBrasilService implements OnModuleInit {
  private readonly logger = new Logger(AnacBrasilService.name);

  constructor(
    private readonly cola: ColaAnacBrasil,
    private readonly registro: EjecucionesRepository,
    private readonly ejecuciones: EjecucionesAnacBrasilRepository,
    private readonly recuperacion: RecuperacionAnacBrasil,
  ) {}

  onModuleInit() {
    // Programador y recuperación son del worker: la API solo encola.
    if (!ejecutaWorker()) return;
    return this.recuperacion.iniciar();
  }

  async ejecutar(
    periodo: string | undefined,
    solicitanteId?: string,
    origen: OrigenVra = {},
  ) {
    const mes = exigirMesAdmitido(periodo, zonaHorariaDe(origen));
    if (!origen.servicio) await this.ejecuciones.asegurarServicio();
    const record = await this.ejecuciones.registrarSolicitud(
      origen.servicio,
      nuevaEjecucion(mes, solicitanteId, origen),
    );
    if (!record) throw new DisparoOmitido();
    await encolarORecuperar(this.logger, `ANAC Brasil ${record.id}`, () =>
      this.cola.encolar(record.id, mes),
    );
    return { ejecucionId: record.id };
  }

  async reintentar(id: string, solicitanteId?: string) {
    const job = await this.ejecuciones.buscarEjecucion(id);
    if (!job)
      throw new NotFoundException('Ejecución de ANAC Brasil inexistente');
    if (job.estado !== 'failed')
      throw new ConflictException('Sólo se reintentan ejecuciones fallidas');
    if (!job.periodo || !esPeriodo(job.periodo))
      throw new BadRequestException('La ejecución no conserva su mes');
    const proceso =
      job.servicioId === SERVICIO_ANAC_BRASIL_ID
        ? null
        : await this.ejecuciones.buscarServicio(job.servicioId);
    return this.ejecutar(job.periodo, solicitanteId, {
      servicio: proceso
        ? { id: proceso.id, actualizadoEn: proceso.actualizadoEn }
        : undefined,
      programacionOriginal: programacionDe(job.instantaneaConfiguracion),
    });
  }

  async descartes(id: string, intento?: number) {
    const job = await this.ejecuciones.buscarEjecucion(id);
    if (!job)
      throw new NotFoundException('Ejecución de ANAC Brasil inexistente');
    return this.registro.muestras(id, intento ?? job.intento);
  }

  async cargas(): Promise<CargaDto[]> {
    const ids = await this.ejecuciones.idsServicios();
    const [filas, { ids: vigentes }] = await Promise.all([
      this.registro.recientes(ids),
      this.registro.vigentes(ids),
    ]);
    return filas.map((fila) =>
      aCargaDto(fila, { reintentaDesde: ['failed'], vigentes }),
    );
  }

  /** La fuente es pública y su carga manual no depende de ningún servicio pausado. */
  async estado(): Promise<EstadoFuenteDto> {
    const ids = await this.ejecuciones.idsServicios();
    const [cargas, { periodos }] = await Promise.all([
      this.cargas(),
      this.registro.vigentes(ids),
    ]);
    return {
      credencial: null,
      pausado: false,
      parcial: false,
      esperaCuotaMs: null,
      ultimaCarga: cargas[0] ?? null,
      ultimoPeriodo: periodos.at(-1) ?? null,
    };
  }
}

function zonaHorariaDe({ servicio, programacionOriginal }: OrigenVra) {
  return (
    servicio?.disparo?.zonaHoraria ?? programacionOriginal?.zonaHoraria ?? 'UTC'
  );
}

function nuevaEjecucion(
  periodo: string,
  solicitanteId: string | undefined,
  { servicio, programacionOriginal }: OrigenVra,
): NuevaEjecucionVra {
  return {
    periodo,
    servicioId: servicio?.id ?? SERVICIO_ANAC_BRASIL_ID,
    disparoId: servicio?.disparo?.id ?? null,
    solicitanteId: solicitanteId ?? null,
    programacion: servicio?.disparo ?? programacionOriginal ?? null,
  };
}

function exigirMesAdmitido(periodo: string | undefined, zonaHoraria: string) {
  if (!periodo || !esPeriodo(periodo))
    throw new BadRequestException('Seleccioná un mes');
  if (periodo > mesCalendarioAnterior(zonaHoraria))
    throw new BadRequestException('Seleccioná un mes finalizado');
  // Antes de 2020 Brasil tenía horario de verano: la conversión a UTC no sería exacta.
  if (periodo < PRIMER_PERIODO_VRA)
    throw new BadRequestException(
      `El VRA se carga desde ${PRIMER_PERIODO_VRA}`,
    );
  return periodo;
}

function programacionDe(instantanea: unknown) {
  if (!instantanea || typeof instantanea !== 'object') return undefined;
  return (
    (instantanea as { configuracionProgramacion?: ProgramacionServicio })
      .configuracionProgramacion ?? undefined
  );
}
