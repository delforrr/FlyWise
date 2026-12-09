import { Injectable } from '@nestjs/common';
import {
  correspondenciasAnac,
  identidadesAnac,
  traficoPorCodigo,
  type FiltroCorrespondencias,
} from './correspondencias.repository.js';
import {
  leerPublicacionAnac,
  revisionDe,
  type FiltroActividad,
} from './consultas-actividad.js';
import { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';
import {
  ahoraUtc,
  timestampToJson,
} from '../../../infraestructura/postgres/timestamp.js';
import type { MovimientoAnac } from '../adaptador/anac.js';
import { bloquear } from '../../../infraestructura/postgres/bloqueo-transaccional.js';
import { publicarEjecucion } from '../../../ingesta/servicios/servicios.js';
import { SERVICIO_ANAC_ID } from '../../../ingesta/servicios/servicios.constants.js';
import {
  configuracionDe,
  filaDe,
} from '../../../ingesta/aplicacion/configuracion-proceso.js';

/** Recurso anual oficial de ANAC; el administrador puede reemplazarlo. */
const FICHA_ANAC =
  'https://datos.transporte.gob.ar/dataset/aterrizajes-y-despegues-procesados-por-la-administracion-nacional-de-aviacion-civil-anac/archivo/7b6d0103-0a69-4c67-aed9-33cb58ae12f5';
const NOMBRE_ANAC = 'ANAC: actividad aeroportuaria';
const CONFIGURACION_INICIAL: ConfiguracionAnac = {
  fichaUrl: FICHA_ANAC,
  expresionCron: '0 5 20 * *',
  zonaHoraria: 'UTC',
  nombre: NOMBRE_ANAC,
  pausado: true,
};
const EJECUCIONES_RECIENTES = 20;
const anac = { servicioId: SERVICIO_ANAC_ID };

export interface ConfiguracionAnac {
  fichaUrl: string;
  expresionCron: string;
  zonaHoraria: string;
  nombre: string;
  pausado: boolean;
}
export interface SnapshotAnac {
  conexion: { fichaUrl: string; periodo: string };
  mapeoEsquema: [];
  configuracionProgramacion: { maximoReintentos: number };
}

/** Lee la instantánea guardada en una ejecución ANAC. */
export function snapshotAnacDe(json: unknown): SnapshotAnac {
  const conexion = (json as Partial<SnapshotAnac> | null)?.conexion;
  if (
    typeof conexion?.fichaUrl !== 'string' ||
    typeof conexion.periodo !== 'string'
  )
    throw new Error('La ejecución ANAC no conserva su configuración');
  return json as SnapshotAnac;
}

/** Persistencia de la ingesta y las consultas de actividad aeroportuaria ANAC. */
@Injectable()
export class ActividadRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Configuración del servicio ANAC; sin servicio creado, la inicial en pausa. */
  async configuracion(): Promise<ConfiguracionAnac> {
    const fila = await this.prisma.models.Servicio.first({
      id: SERVICIO_ANAC_ID,
    });
    if (!fila) return CONFIGURACION_INICIAL;
    const conexion: object = configuracionDe(fila).conexion;
    return {
      fichaUrl:
        'fichaUrl' in conexion && typeof conexion.fichaUrl === 'string'
          ? conexion.fichaUrl
          : '',
      expresionCron: fila.expresionCron,
      zonaHoraria: fila.zonaHoraria,
      nombre: fila.nombre,
      pausado: fila.pausado,
    };
  }

  async guardarConfiguracion(config: ConfiguracionAnac) {
    const datos = {
      pausado: config.pausado,
      nombre: config.nombre,
      ...filaDe({
        conexion: { fichaUrl: config.fichaUrl },
        configuracionProgramacion: {
          expresionCron: config.expresionCron,
          zonaHoraria: config.zonaHoraria,
        },
      }),
    };
    const actualizado = await this.prisma.models.Servicio.where({
      id: SERVICIO_ANAC_ID,
    }).update(datos);
    if (!actualizado) await this.crearServicio(datos);
  }

  /** ANAC no se siembra: su servicio nace al configurarlo o ejecutarlo por primera vez. */
  private async crearServicio(
    datos: ReturnType<typeof filaDe> & { pausado: boolean; nombre?: string },
  ) {
    await this.prisma.models.Servicio.createAndCount(
      [
        {
          id: SERVICIO_ANAC_ID,
          slug: 'anac',
          proveedor: 'ANAC',
          entidadDestino: 'actividad',
          descripcion: 'Movimientos mensuales publicados por ANAC.',
          esSistema: true,
          ...datos,
          nombre: datos.nombre ?? NOMBRE_ANAC,
        },
      ],
      { onConflict: 'skip' },
    );
  }

  // --- Ejecuciones ETL ---

  async crearEjecucion(snapshot: SnapshotAnac, solicitanteId?: string) {
    const config = await this.configuracion();
    await this.crearServicio({
      pausado: config.pausado,
      nombre: config.nombre,
      ...filaDe({
        conexion: { fichaUrl: config.fichaUrl },
        configuracionProgramacion: {
          expresionCron: config.expresionCron,
          zonaHoraria: config.zonaHoraria,
        },
      }),
    });
    return this.prisma.models.Ejecucion.create({
      ...anac,
      periodo: snapshot.conexion.periodo,
      estado: 'pending',
      solicitanteId,
      uriFuente: snapshot.conexion.fichaUrl,
      instantaneaConfiguracion: { ...snapshot },
    });
  }

  ejecucionAnac(id: string) {
    return this.prisma.models.Ejecucion.first({ id, ...anac });
  }

  ejecucionAnacOrThrow(id: string) {
    return this.prisma.models.Ejecucion.firstOrThrow({ id, ...anac });
  }

  ejecuciones() {
    return this.prisma.models.Ejecucion.where(anac)
      .orderBy((job) => job.creadoEn.desc())
      .limit(EJECUCIONES_RECIENTES)
      .all();
  }

  // --- Revisiones y publicación ---

  guardarMovimientos(ejecucionId: string, filas: MovimientoAnac[]) {
    return this.prisma.models.MovimientoAeropuerto.createAndCount(
      filas.map(({ fechaUtc, ...fila }) => ({
        ...fila,
        ejecucionId,
        fechaUtc: fechaUtc.slice(0, -1).replace('T', ' '),
      })),
    );
  }

  /** Reinicia la revisión (la ejecución) del mes; devuelve null si ya fue publicada. */
  prepararRevision(periodo: string, ejecucionId: string, uri: string) {
    return this.prisma.db.transaction(async (tx) => {
      const job = await tx.orm.public.Ejecucion.where({ id: ejecucionId })
        .select('intento', 'estado')
        .forUpdate()
        .firstOrThrow();
      // Una revisión publicada alguna vez es inmutable, aunque otra la haya reemplazado como vigente.
      if (job.estado === 'completed') return null;
      await tx.orm.public.Ejecucion.where({ id: ejecucionId }).update({
        periodo,
        uriFuente: uri,
        checksumFuente: null,
      });
      await tx.orm.public.MovimientoAeropuerto.where({
        ejecucionId,
      }).deleteAndCount();
      return job;
    });
  }

  publicarRevision(datos: {
    periodo: string;
    ejecucionId: string;
    intento: number;
    uri: string;
    checksum: string;
    filasProcesadas: number;
  }) {
    const { periodo, ejecucionId, intento, uri, checksum, filasProcesadas } =
      datos;
    return this.prisma.db.transaction(async (tx) => {
      await tx.orm.public.Ejecucion.where({ id: ejecucionId })
        .select('id')
        .forUpdate()
        .firstOrThrow();
      await bloquear(tx, `anac:${periodo}`);
      await publicarEjecucion(tx, SERVICIO_ANAC_ID, periodo, ejecucionId);
      await tx.orm.public.Ejecucion.where({ id: ejecucionId }).update({
        estado: 'completed',
        finalizadoEn: ahoraUtc(),
        filasTotales: filasProcesadas,
        filasProcesadas,
        filasInsertadas: filasProcesadas,
        filasDescartadas: 0,
        checksumFuente: checksum,
        uriFuente: uri,
      });
      await tx.orm.public.EventoEjecucion.create({
        ejecucionId,
        intento,
        nivel: 'success',
        mensaje: 'Mes ANAC publicado; las revisiones anteriores se conservan',
      });
    });
  }

  async rechazarRevision(
    ejecucionId: string,
    filasProcesadas: number,
    filasDescartadas: number,
  ) {
    // La revisión es la ejecución: rechazarla la deja fallida aunque nadie la procese por la cola.
    await this.prisma.models.Ejecucion.where({ id: ejecucionId }).update({
      estado: 'failed',
      finalizadoEn: ahoraUtc(),
      filasTotales: filasProcesadas + filasDescartadas,
      filasProcesadas,
      filasInsertadas: filasProcesadas,
      filasDescartadas,
    });
  }

  /** Revisiones del mes: cada ejecución ANAC de ese período, marcando la vigente. */
  async revisiones(periodo: string) {
    const [ejecuciones, publicacion] = await Promise.all([
      this.prisma.models.Ejecucion.where({ ...anac, periodo })
        .orderBy((job) => job.creadoEn.desc())
        .limit(EJECUCIONES_RECIENTES)
        .all(),
      this.prisma.models.Publicacion.select('ejecucionId').first({
        ...anac,
        periodo,
      }),
    ]);
    return ejecuciones.map((job) => ({
      ...revisionDe(job),
      actualizadoEn: timestampToJson(job.finalizadoEn ?? job.creadoEn),
      vigente: publicacion ? publicacion.ejecucionId === job.id : null,
    }));
  }

  // --- Consulta de la publicación vigente ---

  /** Lee la revisión publicada del mes; null si todavía no hay publicación. */
  leerPublicacion(dto: FiltroActividad, conectividad: boolean) {
    return leerPublicacionAnac(this.prisma, dto, conectividad);
  }

  // --- Identidades y correspondencias ---

  correspondencias(filtro: FiltroCorrespondencias) {
    return correspondenciasAnac(this.prisma, filtro);
  }

  async codigosPublicados(periodo: string) {
    return [...(await traficoPorCodigo(this.prisma, periodo)).keys()];
  }

  async codigosResueltos(codigos: string[]) {
    if (!codigos.length) return new Set<string>();
    const identidades = await identidadesAnac(this.prisma, codigos);
    return new Set(
      identidades
        .filter((i) => i.aeropuertoId !== null || i.rechazadoEn !== null)
        .map((i) => i.identificador),
    );
  }

  async aeropuertosActivos(oaci: string[]) {
    const filas = await this.prisma.models.Aeropuerto.where({
      archivadoEn: null,
    })
      .where((a) => a.icao.in(oaci))
      .select('id', 'icao')
      .all();
    return filas.flatMap(({ id, icao }) => (icao ? [{ id, icao }] : []));
  }

  /** Vínculo automático: solo crea o completa identidades todavía pendientes. */
  async vincular(vinculos: { codigo: string; aeropuertoId: string }[]) {
    await this.prisma.db.transaction(async (tx) => {
      for (const { codigo, aeropuertoId } of vinculos) {
        await tx.orm.public.IdentidadAeropuerto.createAndCount(
          [
            {
              proveedor: 'ANAC',
              identificador: codigo,
              aeropuertoId,
              observacion: { origen: 'automatico' },
            },
          ],
          { onConflict: 'skip' },
        );
        await tx.orm.public.IdentidadAeropuerto.where({
          proveedor: 'ANAC',
          identificador: codigo,
          aeropuertoId: null,
          rechazadoEn: null,
        }).update({ aeropuertoId });
      }
    });
  }

  /** Meses publicados (del más reciente al más antiguo) y valores filtrables del mes. */
  async opciones(periodo?: string) {
    const publicaciones = await this.prisma.models.Publicacion.where({
      servicioId: SERVICIO_ANAC_ID,
    })
      .select('ejecucionId', 'periodo')
      .all();
    const meses = publicaciones
      .flatMap((p) => p.periodo ?? [])
      .sort()
      .reverse();
    const elegido = periodo ?? meses[0];
    const publicacion = publicaciones.find((p) => p.periodo === elegido);
    if (!publicacion) return { meses, clasificaciones: [], calidades: [] };
    const { db } = this.prisma;
    const delMes = db.sql.public.movimientos_aeropuerto
      .select()
      .where((m, sql) => sql.eq(m.ejecucion_id, publicacion.ejecucionId));
    const [clasificaciones, calidades] = await Promise.all([
      db.query(
        delMes
          .select('clasificacion')
          .groupBy('clasificacion')
          .orderBy('clasificacion')
          .build(),
      ),
      db.query(
        delMes.select('calidad').groupBy('calidad').orderBy('calidad').build(),
      ),
    ]);
    return {
      meses,
      clasificaciones: clasificaciones.map((f) => f.clasificacion),
      calidades: calidades.map((f) => f.calidad),
    };
  }

  aeropuertoActivo(id: string) {
    return this.prisma.models.Aeropuerto.first({ id, archivadoEn: null });
  }

  async vincularIdentidad(codigo: string, aeropuertoId: string) {
    await this.prisma.models.IdentidadAeropuerto.upsert({
      create: {
        proveedor: 'ANAC',
        identificador: codigo,
        aeropuertoId,
        observacion: {},
      },
      update: { aeropuertoId, rechazadoEn: null },
    });
  }
}
