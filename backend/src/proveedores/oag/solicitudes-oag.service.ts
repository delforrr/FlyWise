import { ConfigService } from '@nestjs/config';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { encolarORecuperar } from '../../ingesta/ejecuciones/encolado.js';
import type { ServicioAdmitido } from '../../ingesta/servicios/admision-operaciones.js';
import {
  DisparoOmitido,
  type ProgramacionServicio,
} from '../../ingesta/servicios/programacion-servicio.js';
import { OAG_CLAVE_ENTORNO } from './adaptador/flight-info.js';
import {
  alcanceDe,
  type AlcanceOag,
  type TramoOag,
} from './aplicacion/alcance-oag.js';
import { ColaOag } from './cola-oag.service.js';
import type { TrabajoOag } from './cola-oag.js';
import {
  SolicitudesOagRepository,
  type ReanudacionOag,
  type TramoAutorizado,
} from './infraestructura/solicitudes-oag.repository.js';
import {
  ResolverAlcanceOag,
  type ParametrosOag,
} from './resolver-alcance-oag.js';

export type { ReanudacionOag };

/** Qué se pide cargar y desde dónde: sin alcance, se usa el del servicio OAG del sistema. */
export interface SolicitudOag {
  alcance?: AlcanceOag;
  reanudacion?: ReanudacionOag;
  autorizarCambioFuente?: string[];
  servicio?: ServicioAdmitido;
  programacionOriginal?: ProgramacionServicio;
}

/** Solicitud, reintento y consulta de las ejecuciones OAG. */
@Injectable()
export class SolicitudesOag {
  private readonly logger = new Logger(SolicitudesOag.name);

  constructor(
    private readonly solicitudes: SolicitudesOagRepository,
    private readonly cola: ColaOag,
    private readonly resolver: ResolverAlcanceOag,
    private readonly entorno: ConfigService,
  ) {}

  async ejecutarTramo(
    consulta: { origenId: string; destinoId: string; periodo: string },
    solicitanteId: string,
  ) {
    if ((await this.solicitudes.servicioSistema()).pausado)
      throw new ConflictException(
        'El servicio de carga por tramo está pausado',
      );
    const alcance = await this.resolver.resolverAlcance(consulta);
    return this.ejecutar(solicitanteId, { alcance });
  }

  async ejecutar(solicitanteId?: string, solicitud: SolicitudOag = {}) {
    const { servicio, programacionOriginal } = solicitud;
    const sistema = servicio ? undefined : await this.leerSistema();
    this.exigirCredencial();
    const [alcance, ...otrosTramos] = await this.resolverTramos(
      solicitud,
      sistema,
    );
    const reanudacion = reanudacionVigente(solicitud, alcance);
    const ejecucion = await this.solicitudes.registrarSolicitud({
      alcance,
      otrosTramos,
      autorizarCambioFuente: solicitud.autorizarCambioFuente ?? [],
      reanudacion,
      servicio,
      solicitanteId,
      programacion: servicio?.disparo ?? programacionOriginal ?? {},
    });
    if (!ejecucion) throw new DisparoOmitido();
    await encolarORecuperar(this.logger, `OAG ${ejecucion.id}`, () =>
      this.cola.encolar(ejecucion.id),
    );
    return { ejecucionId: ejecucion.id };
  }

  async reintentar(id: string, solicitanteId?: string) {
    const { ejecucion, alcance } = await this.leerReintentable(id);
    const proceso = await this.solicitudes.buscarServicio(ejecucion.servicioId);
    const trabajo =
      ejecucion.estado === 'failed'
        ? await this.cola.queue.getJob(id)
        : undefined;
    if ((trabajo?.data.reintentarDesde ?? 0) > Date.now())
      throw new ConflictException(
        'OAG todavía solicita esperar antes de reintentar',
      );
    return this.ejecutar(solicitanteId, {
      alcance,
      reanudacion: reanudacionDe(ejecucion, alcance, trabajo?.data),
      servicio: proceso
        ? { id: proceso.id, actualizadoEn: proceso.actualizadoEn }
        : undefined,
      programacionOriginal: programacionOriginalDe(ejecucion),
    });
  }

  /** La ejecución debe ser de OAG, haber terminado y conservar el alcance con el que se pidió. */
  private async leerReintentable(id: string) {
    const ejecucion = await this.solicitudes.buscarEjecucion(id);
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
    return { ejecucion, alcance };
  }

  /** Sin servicio propio, la carga usa el servicio del sistema, que no puede estar pausado. */
  private async leerSistema() {
    const sistema = await this.solicitudes.servicioSistema();
    if (sistema.pausado) throw new ConflictException('OAG pausado');
    return sistema;
  }

  private exigirCredencial() {
    if (!this.entorno.get<string>(OAG_CLAVE_ENTORNO)?.trim())
      throw new ConflictException(
        'OAG no cuenta con una credencial configurada',
      );
  }

  /** Resuelve a códigos OAG el alcance pedido o, sin alcance, los tramos del servicio del sistema. */
  private async resolverTramos(
    solicitud: SolicitudOag,
    sistema: ParametrosOag | undefined,
  ): Promise<TramoAutorizado[]> {
    const { alcance, servicio, programacionOriginal } = solicitud;
    if (!alcance) {
      if (!sistema) throw new BadRequestException('Falta el alcance del tramo');
      return this.resolver.resolverTramos(sistema);
    }
    const zonaHoraria =
      servicio?.disparo?.zonaHoraria ?? programacionOriginal?.zonaHoraria;
    return Promise.all(
      [alcance, ...(alcance.otrosTramos ?? [])].map(
        async ({ origenId, destinoId, periodo, autorizarCambioFuente }) => ({
          ...(await this.resolver.resolverAlcance(
            { origenId, destinoId, periodo },
            zonaHoraria,
            programacionOriginal !== undefined,
          )),
          autorizarCambioFuente,
        }),
      ),
    );
  }
}

/** Solo se reanuda una carga de un único tramo, desde la página que dejó guardada la cola. */
function reanudacionDe(
  ejecucion: { iniciadoEn: string | null },
  alcance: AlcanceOag,
  trabajo: TrabajoOag | undefined,
): ReanudacionOag | undefined {
  const checkpoint = trabajo?.avance?.pagina ?? trabajo?.checkpoint;
  return checkpoint && !alcance.otrosTramos?.length && ejecucion.iniciadoEn
    ? { pagina: checkpoint, iniciadoEn: ejecucion.iniciadoEn }
    : undefined;
}

/** Una reanudación solo vale si la carga resuelve al mismo tramo que la interrumpida. */
function reanudacionVigente(
  { alcance: anterior, reanudacion }: SolicitudOag,
  resuelto: TramoOag,
) {
  const mismoTramo =
    !anterior ||
    (resuelto.origenCodigo === anterior.origenCodigo &&
      resuelto.destinoCodigo === anterior.destinoCodigo &&
      resuelto.tipoCodigo === anterior.tipoCodigo);
  return mismoTramo ? reanudacion : undefined;
}

function programacionOriginalDe(ejecucion: {
  instantaneaConfiguracion: unknown;
}) {
  const snapshot = ejecucion.instantaneaConfiguracion as {
    configuracionProgramacion?: ProgramacionServicio;
  };
  return snapshot.configuracionProgramacion ?? {};
}
