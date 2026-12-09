import { Injectable } from '@nestjs/common';
import { EjecucionesRepository } from '../../../ingesta/ejecuciones/ejecuciones.repository.js';
import {
  admitirDisparo,
  exigirIngestaDisponible,
  exigirServicioDisponible,
  type ServicioAdmitido,
} from '../../../ingesta/servicios/admision-operaciones.js';
import type { ProgramacionServicio } from '../../../ingesta/servicios/programacion-servicio.js';
import { SERVICIO_BTS_ID } from '../../../ingesta/servicios/servicios.constants.js';
import {
  publicarEjecucion,
  serviciosDe,
} from '../../../ingesta/servicios/servicios.js';
import { bloquear } from '../../../infraestructura/postgres/bloqueo-transaccional.js';
import type { Transaction } from '../../../infraestructura/postgres/db.js';
import { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';
import type { PoblacionBtsDto } from '../../../operaciones/otp/dto/poblacion-bts.dto.js';
import { publicarPoblacionesCandidatas } from '../../../operaciones/otp/infraestructura/poblaciones-candidatas.repository.js';
import { urlBts } from '../periodo-bts.js';

const MESES_COBERTURA = 100;

/** Datos de una ejecución BTS que se va a solicitar. */
export interface NuevaEjecucionBts {
  periodo: string;
  servicioId: string;
  disparoId: string | null;
  solicitanteId: string | null;
  autorizadas: PoblacionBtsDto[];
  programacion: ProgramacionServicio | null;
}

/** Persistencia de las ejecuciones BTS: solicitud, búsqueda, publicación y cobertura. */
@Injectable()
export class EjecucionesBtsRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly registro: EjecucionesRepository,
  ) {}

  /** Ids de los servicios BTS: las ejecuciones se filtran por servicio, no por un texto de fuente. */
  idsServicios() {
    return serviciosDe(this.prisma.db, 'BTS');
  }

  /** Ejecución BTS (de cualquier servicio BTS) o null. */
  async buscarEjecucion(id: string) {
    const servicios = await this.idsServicios();
    return this.prisma.models.Ejecucion.where({ id })
      .where((row) => row.servicioId.in(servicios))
      .first();
  }

  buscarServicio(id: string) {
    return this.prisma.models.Servicio.first({ id });
  }

  /** BTS no se siembra: su servicio por defecto nace con la primera carga manual. */
  async asegurarServicio() {
    await this.prisma.models.Servicio.createAndCount(
      [
        {
          id: SERVICIO_BTS_ID,
          nombre: 'BTS: On-Time Performance',
          slug: 'bts',
          proveedor: 'BTS',
          entidadDestino: 'otp_metrics',
          descripcion: 'Cargas mensuales manuales de BTS.',
          esSistema: true,
          configuracion: { conexion: {}, mapeoEsquema: [] },
        },
      ],
      { onConflict: 'skip' },
    );
  }

  /**
   * Abre la transacción de la solicitud: admite la carga y, si se admite, crea la ejecución y su
   * evento. Devuelve la ejecución creada o null si el disparo se omitió.
   */
  registrarSolicitud(
    servicio: ServicioAdmitido | undefined,
    periodo: string,
    datos: NuevaEjecucionBts,
  ) {
    return this.prisma.db.transaction(async (tx) =>
      (await admitir(tx, servicio, periodo)) ? this.crear(tx, datos) : null,
    );
  }

  private async crear(tx: Transaction, datos: NuevaEjecucionBts) {
    const { periodo } = datos;
    const uriFuente = urlBts(periodo);
    const ejecucion = await tx.orm.public.Ejecucion.create({
      servicioId: datos.servicioId,
      // La clave del disparo hace idempotente el cron aunque la ejecución falle.
      claveDisparo: datos.disparoId,
      periodo,
      estado: 'pending',
      solicitanteId: datos.solicitanteId,
      uriFuente,
      instantaneaConfiguracion: {
        conexion: {
          periodo,
          urlEndpoint: uriFuente,
          autorizarCambioFuente: datos.autorizadas.map(
            ({ origenId, destinoId, aerolineaId }) => ({
              origenId,
              destinoId,
              aerolineaId,
            }),
          ),
        },
        mapeoEsquema: [],
        configuracionProgramacion: datos.programacion,
      },
    });
    await tx.orm.public.EventoEjecucion.create({
      ejecucionId: ejecucion.id,
      nivel: 'info',
      mensaje: `Carga BTS solicitada para ${periodo}`,
    });
    return ejecucion;
  }

  /** Publicaciones vigentes de BTS (una por mes), con los conteos de su ejecución. */
  async publicacionesRecientes() {
    return await this.prisma.models.Publicacion.where({
      servicioId: SERVICIO_BTS_ID,
    })
      .include('ejecucion', (ejecucion) =>
        ejecucion.select('filasProcesadas', 'filasDescartadas'),
      )
      .orderBy((fila) => fila.periodo.desc())
      .limit(MESES_COBERTURA)
      .all();
  }

  /**
   * Publica la ejecución lista: `publicarLista` abre la transacción y, dentro de ella, se
   * promueven las poblaciones autorizadas y se apunta la publicación vigente del mes.
   */
  publicar(id: string, intento: number, periodo: string) {
    return this.registro.publicarLista(id, intento, async (tx, job) => {
      const permiso = new Set(
        autorizacionesDe(job.instantaneaConfiguracion).map(clavePoblacion),
      );
      await publicarPoblacionesCandidatas(
        tx,
        { periodo, ejecucionId: id, fuente: 'BTS' },
        (poblacion) => permiso.has(clavePoblacion(poblacion)),
      );
      await bloquear(tx, `bts:${periodo}`);
      await publicarEjecucion(tx, SERVICIO_BTS_ID, periodo, id);
      return `BTS ${periodo} publicado: ${job.filasProcesadas} operaciones`;
    });
  }
}

/** Un disparo programado compite por el cupo; una carga manual solo exige que la ingesta esté disponible. */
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

const clavePoblacion = ({
  origenId,
  destinoId,
  aerolineaId,
}: PoblacionBtsDto) => JSON.stringify([origenId, destinoId, aerolineaId]);

/** Cambios de fuente que el administrador autorizó al solicitar la carga. */
function autorizacionesDe(instantanea: unknown): PoblacionBtsDto[] {
  if (!instantanea || typeof instantanea !== 'object') return [];
  const { conexion } = instantanea as {
    conexion?: { autorizarCambioFuente?: PoblacionBtsDto[] };
  };
  return conexion?.autorizarCambioFuente ?? [];
}
