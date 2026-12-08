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
import { claveTramoOag, type TramoOag } from '../aplicacion/alcance-oag.js';
import { hayPublicacionPosterior } from './publicacion-oag.repository.js';
import { ServiciosOagRepository } from './servicios-oag.repository.js';

export type TramoAutorizado = TramoOag & { autorizarCambioFuente?: string[] };

/** Datos de una ejecución OAG que se va a solicitar. */
export interface NuevaEjecucionOag {
  alcance: TramoOag;
  otrosTramos: TramoAutorizado[];
  autorizarCambioFuente: string[];
  reanudaDe: string | undefined;
  campania?: { hasta: number };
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

  /** Tramos que otra carga publicó con OAG después de iniciarse la que se reanuda. */
  async tramosSuperados(ejecucionId: string, tramos: TramoOag[]) {
    const anterior = await this.servicios.buscarEjecucion(ejecucionId);
    const desde = anterior?.iniciadoEn;
    if (!desde) return new Set(tramos.map(claveTramoOag));
    return this.prisma.db.transaction(async (tx) => {
      const superados = new Set<string>();
      for (const tramo of tramos)
        if (await hayPublicacionPosterior(tx, tramo, { ejecucionId, desde }))
          superados.add(claveTramoOag(tramo));
      return superados;
    });
  }

  /**
   * Abre la transacción de la solicitud: admite la carga y crea la ejecución con su
   * evento. Devuelve la ejecución o null si el disparo se omitió.
   */
  registrarSolicitud(datos: NuevaEjecucionOag) {
    return this.prisma.db.transaction(async (tx) => {
      if (!(await admitir(tx, datos.servicio, datos.alcance.periodo)))
        return null;
      return this.crear(tx, datos);
    });
  }

  private async crear(tx: Transaction, datos: NuevaEjecucionOag) {
    const { alcance, otrosTramos, servicio } = datos;
    const record = await tx.orm.public.Ejecucion.create({
      estado: 'pending',
      solicitanteId: datos.solicitanteId ?? null,
      servicioId: servicio?.id ?? PROCESO_OAG_ID,
      claveDisparo: servicio?.disparo?.id ?? null,
      periodo: alcance.periodo,
      uriFuente: OAG_ENDPOINT,
      instantaneaConfiguracion: {
        conexion: conexionDe(datos),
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

/** Lo que la ejecución leerá, tal como queda en su instantánea. */
function conexionDe(datos: NuevaEjecucionOag) {
  const { alcance, otrosTramos, reanudaDe, campania } = datos;
  return {
    ...alcance,
    autorizarCambioFuente: datos.autorizarCambioFuente,
    ...(otrosTramos.length && { otrosTramos }),
    ...(reanudaDe && { reanudaDe }),
    ...(campania && { campania }),
  };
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
