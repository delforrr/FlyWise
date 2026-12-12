import { Injectable } from '@nestjs/common';
import { EjecucionesRepository } from '../../../ingesta/ejecuciones/ejecuciones.repository.js';
import {
  admitirDisparo,
  exigirIngestaDisponible,
  exigirServicioDisponible,
  type ServicioAdmitido,
} from '../../../ingesta/servicios/admision-operaciones.js';
import type { ProgramacionServicio } from '../../../ingesta/servicios/programacion-servicio.js';
import {
  publicarEjecucion,
  serviciosDe,
} from '../../../ingesta/servicios/servicios.js';
import { bloquear } from '../../../infraestructura/postgres/bloqueo-transaccional.js';
import type { Transaction } from '../../../infraestructura/postgres/db.js';
import { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';
import { publicarPoblacionesCandidatas } from '../../../operaciones/otp/infraestructura/poblaciones-candidatas.repository.js';
import { PROVEEDOR_ANAC_BRASIL } from '../anac-brasil.constants.js';
import { SERVICIO_ANAC_BRASIL } from '../servicio-anac-brasil.js';

/** Datos de una ejecución que se va a solicitar. */
export interface NuevaEjecucionVra {
  periodo: string;
  servicioId: string;
  disparoId: string | null;
  solicitanteId: string | null;
  programacion: ProgramacionServicio | null;
}

/** Persistencia de las ejecuciones de ANAC Brasil: solicitud, búsqueda y publicación. */
@Injectable()
export class EjecucionesAnacBrasilRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly registro: EjecucionesRepository,
  ) {}

  idsServicios() {
    return serviciosDe(this.prisma.db, PROVEEDOR_ANAC_BRASIL);
  }

  async buscarEjecucion(id: string) {
    const servicios = await this.idsServicios();
    return this.prisma.models.Ejecucion.where({ id })
      .where((row) => row.servicioId.in(servicios))
      .first();
  }

  buscarServicio(id: string) {
    return this.prisma.models.Servicio.first({ id });
  }

  /** Respaldo para bases donde la siembra aún no creó el servicio de sistema. */
  async asegurarServicio() {
    await this.prisma.models.Servicio.createAndCount([SERVICIO_ANAC_BRASIL], {
      onConflict: 'skip',
    });
  }

  /** Admite la carga y, si se admite, crea la ejecución; null si el disparo se omitió. */
  registrarSolicitud(
    servicio: ServicioAdmitido | undefined,
    datos: NuevaEjecucionVra,
  ) {
    return this.prisma.db.transaction(async (tx) =>
      (await admitir(tx, servicio, datos.periodo))
        ? this.crear(tx, datos)
        : null,
    );
  }

  private async crear(tx: Transaction, datos: NuevaEjecucionVra) {
    const { periodo } = datos;
    const ejecucion = await tx.orm.public.Ejecucion.create({
      servicioId: datos.servicioId,
      // La clave del disparo hace idempotente el cron aunque la ejecución falle.
      claveDisparo: datos.disparoId,
      periodo,
      estado: 'pending',
      solicitanteId: datos.solicitanteId,
      instantaneaConfiguracion: {
        conexion: { periodo },
        mapeoEsquema: [],
        configuracionProgramacion: datos.programacion,
      },
    });
    await tx.orm.public.EventoEjecucion.create({
      ejecucionId: ejecucion.id,
      nivel: 'info',
      mensaje: `Carga del VRA solicitada para ${periodo}`,
    });
    return ejecucion;
  }

  /**
   * Publica la ejecución lista: las poblaciones del mes pasan a métricas pendientes (el
   * outbox de OTP las recalcula) y la ejecución queda como la vigente del mes.
   */
  publicar(id: string, intento: number, periodo: string) {
    return this.registro.publicarLista(id, intento, async (tx, job) => {
      await publicarPoblacionesCandidatas(
        tx,
        { periodo, ejecucionId: id, fuente: PROVEEDOR_ANAC_BRASIL },
        () => false,
      );
      await bloquear(tx, `anac-brasil:${periodo}`);
      await publicarEjecucion(tx, SERVICIO_ANAC_BRASIL.id, periodo, id);
      return `VRA ${periodo} publicado: ${job.filasProcesadas} operaciones`;
    });
  }
}

/** Un disparo programado compite por el cupo; una carga manual solo exige que la ingesta esté libre. */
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
  return true;
}
