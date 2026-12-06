import { ConflictException, Injectable } from '@nestjs/common';
import {
  admitirDisparo,
  exigirIngestaDisponible,
  exigirServicioDisponible,
  type ServicioAdmitido,
} from '../../../ingesta/servicios/admision-operaciones.js';
import type { ProgramacionServicio } from '../../../ingesta/servicios/programacion-servicio.js';
import { PROCESO_OAG_ID } from '../../../ingesta/servicios/servicios.constants.js';
import type { Transaction } from '../../../infraestructura/postgres/db.js';
import { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';
import { OAG_ENDPOINT } from '../adaptador/flight-info.js';
import type { CheckpointOag, TramoOag } from '../aplicacion/alcance-oag.js';
import { hayPublicacionPosterior } from './publicacion-oag.repository.js';
import { ServiciosOagRepository } from './servicios-oag.repository.js';

/** Reanuda una carga desde la página en la que se interrumpió. */
export interface ReanudacionOag {
  pagina: CheckpointOag;
  iniciadoEn: string;
}

export type TramoAutorizado = TramoOag & { autorizarCambioFuente?: string[] };

/** Datos de una ejecución OAG que se va a solicitar. */
export interface NuevaEjecucionOag {
  alcance: TramoOag;
  otrosTramos: TramoAutorizado[];
  autorizarCambioFuente: string[];
  reanudacion: ReanudacionOag | undefined;
  servicio: ServicioAdmitido | undefined;
  solicitanteId: string | undefined;
  programacion: ProgramacionServicio;
}

/** Persistencia de las solicitudes de ejecución OAG. */
@Injectable()
export class SolicitudesOagRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly servicios: ServiciosOagRepository,
  ) {}

  servicioSistema() {
    return this.servicios.servicioSistema();
  }

  buscarServicio(id: string) {
    return this.servicios.buscarServicio(id);
  }

  buscarEjecucion(id: string) {
    return this.servicios.buscarEjecucion(id);
  }

  /**
   * Abre la transacción de la solicitud: admite la carga, vigila que la reanudación siga siendo
   * válida y crea la ejecución con su evento. Devuelve la ejecución o null si el disparo se omitió.
   */
  registrarSolicitud(datos: NuevaEjecucionOag) {
    return this.prisma.db.transaction(async (tx) => {
      if (!(await admitir(tx, datos.servicio, datos.alcance.periodo)))
        return null;
      return this.crear(tx, {
        ...datos,
        checkpoint: await checkpointVigente(
          tx,
          datos.alcance,
          datos.reanudacion,
        ),
      });
    });
  }

  private async crear(
    tx: Transaction,
    datos: NuevaEjecucionOag & { checkpoint: CheckpointOag | undefined },
  ) {
    const { alcance, otrosTramos, checkpoint, servicio } = datos;
    const record = await tx.orm.public.Ejecucion.create({
      estado: 'pending',
      solicitanteId: datos.solicitanteId ?? null,
      servicioId: servicio?.id ?? PROCESO_OAG_ID,
      claveDisparo: servicio?.disparo?.id ?? null,
      periodo: alcance.periodo,
      uriFuente: OAG_ENDPOINT,
      instantaneaConfiguracion: {
        conexion: {
          ...alcance,
          autorizarCambioFuente: datos.autorizarCambioFuente,
          ...(otrosTramos.length && { otrosTramos }),
          ...(checkpoint && { checkpoint }),
        },
        mapeoEsquema: [],
        configuracionProgramacion: datos.programacion,
      },
    });
    await tx.orm.public.EventoEjecucion.create({
      ejecucionId: record.id,
      nivel: 'info',
      mensaje: `Carga OAG solicitada para ${alcance.periodo}: ${alcance.origenCodigo} → ${alcance.destinoCodigo}${otrosTramos.length ? ` y ${otrosTramos.length} más` : ''}`,
    });
    return record;
  }
}

/** La reanudación solo vale para el mismo tramo y si nadie publicó otra carga mientras tanto. */
async function checkpointVigente(
  tx: Transaction,
  alcance: TramoOag,
  reanudacion: ReanudacionOag | undefined,
) {
  if (!reanudacion) return undefined;
  return (await hayPublicacionPosterior(tx, alcance, reanudacion.iniciadoEn))
    ? undefined
    : reanudacion.pagina;
}

/** Un disparo programado compite por el cupo; una carga manual exige que la ingesta esté disponible. */
async function admitir(
  tx: Transaction,
  servicio: ServicioAdmitido | undefined,
  periodo: string,
) {
  const disparo = servicio?.disparo;
  if (servicio && disparo)
    return admitirDisparo(tx, { ...servicio, disparo }, periodo);
  await exigirIngestaDisponible(tx);
  if (servicio) await exigirServicioDisponible(tx, servicio);
  else await exigirServicioSistemaActivo(tx);
  return true;
}

async function exigirServicioSistemaActivo(tx: Transaction) {
  const proceso = await tx.orm.public.Servicio.where({ id: PROCESO_OAG_ID })
    .select('pausado')
    .forUpdate()
    .first();
  if (!proceso || proceso.pausado) throw new ConflictException('OAG pausado');
}
