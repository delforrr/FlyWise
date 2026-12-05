import { Injectable } from '@nestjs/common';
import { FunctionCallExpr } from '@prisma/orm-postgres/relational-core/ast';
import { ExpressionImpl } from '@prisma/orm-postgres/relational-core/expression';
import { PrismaService } from '../../infrastructure/postgres/prisma.service.js';
import {
  ahoraUtc,
  timestampToJson,
} from '../../infrastructure/postgres/timestamp.js';
import type { MovimientoAnac } from '../../adapters/anac/anac.js';
import { bloquear } from '../../infrastructure/postgres/bloqueo-transaccional.js';
import {
  publicarEjecucion,
  SERVICIO_ANAC_ID,
} from '../../infrastructure/postgres/servicios.js';
import {
  configuracionDe,
  filaDe,
} from '../../adapters/pipeline-configuration.js';

/** Recurso anual oficial de ANAC; el administrador puede reemplazarlo. */
const FICHA_ANAC =
  'https://datos.transporte.gob.ar/dataset/aterrizajes-y-despegues-procesados-por-la-administracion-nacional-de-aviacion-civil-anac/archivo/7b6d0103-0a69-4c67-aed9-33cb58ae12f5';
const CONFIGURACION_INICIAL: ConfiguracionAnac = {
  fichaUrl: FICHA_ANAC,
  expresionCron: '0 5 20 * *',
  pausado: true,
};
const anac = { servicioId: SERVICIO_ANAC_ID };

export interface ConfiguracionAnac {
  fichaUrl: string;
  expresionCron: string;
  pausado: boolean;
}
export interface SnapshotAnac {
  conexion: { fichaUrl: string; periodo: string };
  mapeoEsquema: [];
  configuracionProgramacion: { maximoReintentos: number };
}

interface FiltroActividad {
  periodo: string;
  pagina: number;
  limite: number;
  aeropuerto?: string;
  operador?: string;
  clasificacion?: string;
  calidad?: string;
  movimiento?: string;
}

/** Persistencia de la ingesta y las consultas de actividad aeroportuaria ANAC. */
@Injectable()
export class ActividadStore {
  constructor(private readonly prisma: PrismaService) {}

  /** Configuración del servicio ANAC; sin servicio creado, la inicial en pausa. */
  async configuracion(): Promise<ConfiguracionAnac> {
    const fila = await this.prisma.models.Servicio.first({
      id: SERVICIO_ANAC_ID,
    });
    if (!fila) return CONFIGURACION_INICIAL;
    const conexion = configuracionDe(fila).conexion as unknown as {
      fichaUrl: string;
    };
    return {
      fichaUrl: conexion.fichaUrl,
      expresionCron: fila.expresionCron,
      pausado: fila.pausado,
    };
  }

  async guardarConfiguracion(config: ConfiguracionAnac) {
    const datos = {
      pausado: config.pausado,
      ...filaDe({
        conexion: { fichaUrl: config.fichaUrl },
        configuracionProgramacion: { expresionCron: config.expresionCron },
      }),
    };
    const actualizado = await this.prisma.models.Servicio.where({
      id: SERVICIO_ANAC_ID,
    }).update(datos);
    if (!actualizado) await this.crearServicio(datos);
  }

  /** ANAC no se siembra: su servicio nace al configurarlo o ejecutarlo por primera vez. */
  private async crearServicio(
    datos: ReturnType<typeof filaDe> & { pausado: boolean },
  ) {
    await this.prisma.models.Servicio.createAndCount(
      [
        {
          id: SERVICIO_ANAC_ID,
          nombre: 'ANAC: actividad aeroportuaria',
          proveedor: 'ANAC',
          entidadDestino: 'actividad',
          descripcion: 'Movimientos mensuales publicados por ANAC.',
          esSistema: true,
          ...datos,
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
      ...filaDe({
        conexion: { fichaUrl: config.fichaUrl },
        configuracionProgramacion: { expresionCron: config.expresionCron },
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

  async marcarEncoladoFallido(id: string, mensajeError: string) {
    await this.prisma.models.Ejecucion.where({ id }).update({
      estado: 'failed',
      mensajeError,
    });
  }

  ejecucionAnac(id: string) {
    return this.prisma.models.Ejecucion.first({ id, ...anac });
  }

  ejecucionAnacOrThrow(id: string) {
    return this.prisma.models.Ejecucion.firstOrThrow({ id, ...anac });
  }

  async iniciarIntento(id: string, intento: number) {
    await this.prisma.models.Ejecucion.where({ id }).update({
      estado: 'running',
      intento,
      iniciadoEn: ahoraUtc(),
      finalizadoEn: null,
      mensajeError: null,
      filasTotales: 0,
      filasProcesadas: 0,
      filasInsertadas: 0,
      filasDescartadas: 0,
    });
  }

  async marcarFallida(id: string, mensaje: string) {
    await this.prisma.models.Ejecucion.where({ id }).update({
      estado: 'failed',
      finalizadoEn: ahoraUtc(),
      mensajeError: mensaje,
    });
  }

  async registrarEvento(
    ejecucionId: string,
    intento: number,
    nivel: 'info' | 'success' | 'error',
    mensaje: string,
  ) {
    await this.prisma.models.EventoEjecucion.create({
      ejecucionId,
      intento,
      nivel,
      mensaje,
    });
  }

  ejecuciones() {
    return this.prisma.models.Ejecucion.where(anac)
      .orderBy((job) => job.creadoEn.desc())
      .limit(20)
      .all();
  }

  muestras(ejecucionId: string, intento: number) {
    return this.prisma.models.MuestraDescartada.where({
      ejecucionId,
      intento,
    })
      .select('numeroFila', 'motivo')
      .orderBy((row) => row.numeroFila.asc())
      .limit(100)
      .all();
  }

  async registrarMuestraDescartada(muestra: {
    ejecucionId: string;
    intento: number;
    numeroFila: number;
    motivo: string;
    muestraOriginal: string;
  }) {
    await this.prisma.models.MuestraDescartada.create(muestra);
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
        .limit(20)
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
  async leerPublicacion(dto: FiltroActividad, conectividad: boolean) {
    const { db, models } = this.prisma;
    const periodo = dto.periodo;
    const publicacion = await models.Publicacion.where({ ...anac, periodo })
      .include('ejecucion')
      .first();
    if (!publicacion) return null;

    const revision = revisionDe(publicacion.ejecucion);
    const offset = (dto.pagina - 1) * dto.limite;
    const tablas = db.sql.public;
    const filtrados = tablas.movimientos_aeropuerto
      .select()
      .where((m, sql) =>
        sql.and(
          sql.eq(m.ejecucion_id, revision.id),
          ...(dto.aeropuerto ? [sql.eq(m.aeropuerto, dto.aeropuerto)] : []),
          ...(dto.operador ? [sql.eq(m.operador, dto.operador)] : []),
          ...(dto.clasificacion
            ? [sql.eq(m.clasificacion, dto.clasificacion)]
            : []),
          ...(dto.calidad ? [sql.eq(m.calidad, dto.calidad)] : []),
          ...(dto.movimiento ? [sql.eq(m.movimiento, dto.movimiento)] : []),
          ...(conectividad ? [sql.eq(m.movimiento, 'DESPEGUE')] : []),
        ),
      );
    const porClasificacion = filtrados
      .select('clasificacion', 'movimiento')
      .select('movimientos', (_m, sql) => sql.count())
      .groupBy('clasificacion', 'movimiento')
      .orderBy('clasificacion');
    const conexiones = filtrados
      .select('origen', 'destino', 'operador', 'clasificacion')
      .select('movimientosSalida', (_m, sql) => sql.count())
      .groupBy('origen', 'destino', 'operador', 'clasificacion');

    const [datos, grupos, totalConexiones] = await Promise.all([
      conectividad
        ? db.query(
            conexiones
              .orderBy('origen')
              .orderBy('destino')
              .orderBy('operador')
              .orderBy('clasificacion')
              .limit(dto.limite)
              .offset(offset)
              .build(),
          )
        : db.query(
            filtrados
              .select(
                'movimiento',
                'aeropuerto',
                'origen',
                'destino',
                'operador',
                'clase',
                'clasificacion',
                'calidad',
              )
              .select((m) => ({
                numeroFila: m.numero_fila,
                fechaUtc: m.fecha_utc,
              }))
              .orderBy('fecha_utc')
              .orderBy('numero_fila')
              .limit(dto.limite)
              .offset(offset)
              .build(),
          ),
      db.query(porClasificacion.build()),
      conectividad
        ? db.query(
            tablas.publicaciones
              .lateralJoin('totalConexiones', (lateral) =>
                lateral
                  .from(conexiones.as('conexiones'))
                  .select('total', (_m, sql) => sql.count()),
              )
              .select('total')
              .where((p, sql) =>
                sql.and(
                  sql.eq(p.servicio_id, SERVICIO_ANAC_ID),
                  sql.eq(p.periodo, periodo),
                ),
              )
              .build(),
          )
        : [],
    ]);
    return { revision, datos, grupos, totalConexiones };
  }

  // --- Identidades y correspondencias ---

  async correspondencias(
    dto: Pick<FiltroActividad, 'periodo' | 'pagina' | 'limite'>,
  ) {
    const { db } = this.prisma;
    const tablas = db.sql.public;
    const periodo = dto.periodo;
    // Códigos únicos (origen y destino) de la revisión publicada del mes; la
    // página se aplica dentro del lateral y el total se cuenta sin ella.
    const codigosPublicados = (paginar: boolean) =>
      tablas.publicaciones
        .as('publicacion')
        .lateralJoin('codigos', (lateral) => {
          const codigos = lateral
            .from(tablas.movimientos_aeropuerto.as('filaAnac'))
            .select(
              'codigo',
              ({ filaAnac }) =>
                new ExpressionImpl(
                  FunctionCallExpr.of('jsonb_array_elements_text', [
                    FunctionCallExpr.of('jsonb_build_array', [
                      filaAnac.origen.buildAst(),
                      filaAnac.destino.buildAst(),
                    ]),
                  ]),
                  filaAnac.origen.returnType,
                ),
            )
            .where((f, sql) =>
              sql.eq(f.filaAnac.ejecucion_id, f.publicacion.ejecucion_id),
            )
            .distinct()
            .orderBy('codigo');
          return paginar
            ? codigos.limit(dto.limite).offset((dto.pagina - 1) * dto.limite)
            : codigos;
        });
    const [datos, [{ total }]] = await Promise.all([
      db.query(
        codigosPublicados(true)
          .outerLeftJoin(
            tablas.identidades_aeropuerto.as('identidad'),
            (f, sql) =>
              sql.and(
                sql.eq(f.identidad.proveedor, 'ANAC'),
                sql.eq(f.identidad.identificador, f.codigos.codigo),
              ),
          )
          .outerLeftJoin(tablas.aeropuertos.as('aeropuerto'), (f, sql) =>
            sql.eq(f.aeropuerto.id, f.identidad.aeropuerto_id),
          )
          .select((f) => ({
            codigo: f.codigos.codigo,
            aeropuertoId: f.identidad.aeropuerto_id,
            nombre: f.aeropuerto.nombre,
          }))
          .where((f, sql) =>
            sql.and(
              sql.eq(f.publicacion.servicio_id, SERVICIO_ANAC_ID),
              sql.eq(f.publicacion.periodo, periodo),
            ),
          )
          .orderBy('codigo')
          .build(),
      ),
      db.query(
        codigosPublicados(false)
          .select('total', (_f, sql) => sql.count())
          .where((f, sql) =>
            sql.and(
              sql.eq(f.publicacion.servicio_id, SERVICIO_ANAC_ID),
              sql.eq(f.publicacion.periodo, periodo),
            ),
          )
          .build(),
      ),
    ]);
    return { datos, total };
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
      update: { aeropuertoId },
    });
  }
}

/** Vista de revisión ANAC (forma histórica de la API) a partir de su ejecución. */
function revisionDe(job: {
  id: string;
  periodo: string | null;
  uriFuente: string | null;
  checksumFuente: string | null;
  estado: string;
  filasProcesadas: number;
  filasDescartadas: number;
  creadoEn: string;
  finalizadoEn: string | null;
}) {
  return {
    id: job.id,
    periodo: `${job.periodo}-01`,
    uri: job.uriFuente ?? '',
    checksum: job.checksumFuente,
    estado:
      job.estado === 'completed'
        ? 'publicada'
        : job.estado === 'failed'
          ? 'rechazada'
          : 'procesando',
    filasProcesadas: job.filasProcesadas,
    filasDescartadas: job.filasDescartadas,
    actualizadoEn: job.finalizadoEn ?? job.creadoEn,
  };
}
