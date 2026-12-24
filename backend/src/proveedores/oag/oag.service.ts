import { ConfigService } from '@nestjs/config';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { coberturasDe } from '../../operaciones/dominio/cobertura.js';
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
  type ParametrosTramoOag,
} from './aplicacion/alcance-oag.js';
import { ColaOag } from './cola-oag.service.js';
import {
  SolicitudesOagRepository,
  type TramoAutorizado,
} from './infraestructura/solicitudes-oag.repository.js';
import {
  ResolverAlcanceOag,
  type ParametrosOag,
} from './resolver-alcance-oag.js';

/** Qué se pide cargar y desde dónde: sin alcance, se usa el del servicio OAG del sistema. */
export interface SolicitudOag {
  alcance?: AlcanceOag;
  reanudaDe?: string;
  autorizarCambioFuente?: string[];
  servicio?: ServicioAdmitido;
  programacionOriginal?: ProgramacionServicio;
  campania?: AlcanceOag['campania'];
}

type TramoMuestra = ParametrosTramoOag & { fechas: string[] };

/**
 * Pedidos de carga de OAG: qué tramos se piden, si se pueden pedir ahora, y su registro y
 * encolado. Leerlos (`ProcesarOag`) y retomarlos (`RecuperacionOag`) es trabajo del worker.
 */
@Injectable()
export class OagService {
  private readonly logger = new Logger(OagService.name);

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

  /**
   * Lote de muestra de la carga mensual. Los tramos que OAG no puede consultar por
   * código se omiten.
   */
  async ejecutarMuestra(
    tramos: TramoMuestra[],
    campania: { hasta: number },
    origen: Pick<SolicitudOag, 'servicio'> & { solicitanteId?: string },
  ) {
    const consultables = await this.consultables(tramos);
    if (!consultables.length) return null;
    const [alcance, ...otrosTramos] = consultables;
    return this.ejecutar(origen.solicitanteId, {
      alcance: { ...alcance, otrosTramos },
      servicio: origen.servicio,
      campania,
    });
  }

  private async consultables(tramos: TramoMuestra[]) {
    const resueltos = await Promise.all(
      tramos.map(async ({ fechas, ...tramo }) => {
        try {
          return { ...(await this.resolver.resolverAlcance(tramo)), fechas };
        } catch (error) {
          if (!(error instanceof BadRequestException)) throw error;
          this.logger.warn(
            `Tramo ${tramo.origenId} → ${tramo.destinoId} omitido: ${error.message}`,
          );
          return null;
        }
      }),
    );
    return resueltos.flatMap((tramo) => tramo ?? []);
  }

  async ejecutar(solicitanteId?: string, solicitud: SolicitudOag = {}) {
    const { servicio, programacionOriginal } = solicitud;
    const sistema = servicio ? undefined : await this.leerSistema();
    this.exigirCredencial();
    const [alcance, ...otrosTramos] = await this.resolverTramos(
      solicitud,
      sistema,
    );
    const ejecucion = await this.solicitudes.registrarSolicitud({
      alcance,
      otrosTramos,
      autorizarCambioFuente: solicitud.autorizarCambioFuente ?? [],
      reanudaDe: solicitud.reanudaDe,
      campania: solicitud.campania,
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
      reanudaDe: quedoIncompleta(ejecucion) ? id : undefined,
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
      reanudaDe: undefined,
      campania: undefined,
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
        async ({
          origenId,
          destinoId,
          periodo,
          autorizarCambioFuente,
          fechas,
        }) => ({
          ...(await this.resolver.resolverAlcance(
            { origenId, destinoId, periodo },
            zonaHoraria,
            programacionOriginal !== undefined,
          )),
          autorizarCambioFuente,
          ...(fechas && { fechas }),
        }),
      ),
    );
  }
}

/** Una carga completa se relee entera; una cortada retoma donde quedó. */
function quedoIncompleta({
  estado,
  resultado,
}: {
  estado: string;
  resultado: unknown;
}) {
  return (
    estado === 'failed' ||
    coberturasDe(resultado).some(
      ({ estado }) => !['completo', 'sin-datos'].includes(estado),
    )
  );
}

function programacionOriginalDe(ejecucion: {
  instantaneaConfiguracion: unknown;
}) {
  const snapshot = ejecucion.instantaneaConfiguracion as {
    configuracionProgramacion?: ProgramacionServicio;
  };
  return snapshot.configuracionProgramacion ?? {};
}
