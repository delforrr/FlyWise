import { Injectable } from '@nestjs/common';
import { FunctionCallExpr } from '@prisma/orm-postgres/relational-core/ast';
import { ExpressionImpl } from '@prisma/orm-postgres/relational-core/expression';
import { PrismaService } from '../../infrastructure/postgres/prisma.service.js';
import {
  ahoraUtc,
  timestampToJson,
} from '../../infrastructure/postgres/timestamp.js';
import type { MovimientoAnac } from '../../adapters/anac/anac.js';
import { bloquearMesAnac } from './bloqueo-mes-anac.js';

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

  configuracion(): Promise<ConfiguracionAnac> {
    return this.prisma.models.ActividadAnacConfiguracion.select(
      'fichaUrl',
      'expresionCron',
      'pausado',
    ).firstOrThrow({ id: 'ANAC' });
  }

  async guardarConfiguracion(config: ConfiguracionAnac) {
    await this.prisma.models.ActividadAnacConfiguracion.where({
      id: 'ANAC',
    }).update({
      fichaUrl: config.fichaUrl,
      expresionCron: config.expresionCron,
      pausado: config.pausado,
    });
  }

  // --- Ejecuciones ETL ---

  crearEjecucion(snapshot: SnapshotAnac, solicitanteId?: string) {
    return this.prisma.models.EjecucionEtl.create({
      fuente: 'ANAC',
      estado: 'pending',
      solicitanteId,
      uriFuente: snapshot.conexion.fichaUrl,
      instantaneaConfiguracion: { ...snapshot },
    });
  }

  async marcarEncoladoFallido(id: string, mensajeError: string) {
    await this.prisma.models.EjecucionEtl.where({ id }).update({
      estado: 'failed',
      mensajeError,
    });
  }

  ejecucionAnac(id: string) {
    return this.prisma.models.EjecucionEtl.first({ id, fuente: 'ANAC' });
  }

  ejecucionAnacOrThrow(id: string) {
    return this.prisma.models.EjecucionEtl.firstOrThrow({
      id,
      fuente: 'ANAC',
    });
  }

  async iniciarIntento(id: string, intento: number) {
    await this.prisma.models.EjecucionEtl.where({ id }).update({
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
    await this.prisma.models.EjecucionEtl.where({ id }).update({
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
    await this.prisma.models.EventoEjecucionEtl.create({
      ejecucionId,
      intento,
      nivel,
      mensaje,
    });
  }

  ejecuciones() {
    return this.prisma.models.EjecucionEtl.where({ fuente: 'ANAC' })
      .orderBy((job) => job.iniciadoEn.desc())
      .limit(20)
      .all();
  }

  muestras(ejecucionId: string, intento: number) {
    return this.prisma.models.MuestraDescartadaEtl.where({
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
    await this.prisma.models.MuestraDescartadaEtl.create(muestra);
  }

  // --- Revisiones y publicación ---

  guardarMovimientos(revisionId: string, filas: MovimientoAnac[]) {
    return this.prisma.models.MovimientoAeropuerto.createAndCount(
      filas.map(({ fechaUtc, ...fila }) => ({
        ...fila,
        revisionId,
        fechaUtc: fechaUtc.slice(0, -1).replace('T', ' '),
      })),
    );
  }

  /** Reinicia la revisión de la ejecución; devuelve null si ya fue publicada. */
  prepararRevision(periodo: string, ejecucionId: string, uri: string) {
    return this.prisma.db.transaction(async (tx) => {
      const job = await tx.orm.public.EjecucionEtl.where({ id: ejecucionId })
        .select('intento')
        .forUpdate()
        .firstOrThrow();
      const revision = await tx.orm.public.RevisionActividad.where({
        id: ejecucionId,
      })
        .select('estado')
        .forUpdate()
        .first();
      if (revision?.estado === 'publicada') return null;

      await tx.orm.public.RevisionActividad.upsert({
        create: { id: ejecucionId, periodo: periodo + '-01', uri },
        update: {
          estado: 'procesando',
          filasProcesadas: 0,
          filasDescartadas: 0,
          checksum: null,
          uri,
        },
      });
      await tx.orm.public.MovimientoAeropuerto.where({
        revisionId: ejecucionId,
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
      await tx.orm.public.EjecucionEtl.where({ id: ejecucionId })
        .select('id')
        .forUpdate()
        .firstOrThrow();
      await bloquearMesAnac(tx, periodo);
      await tx.orm.public.RevisionActividad.where({ id: ejecucionId }).update({
        estado: 'publicada',
        checksum,
        filasProcesadas,
        filasDescartadas: 0,
        actualizadoEn: ahoraUtc(),
      });
      await tx.orm.public.PublicacionActividad.upsert({
        create: { periodo: periodo + '-01', revisionId: ejecucionId },
        update: { revisionId: ejecucionId },
      });
      await tx.orm.public.EjecucionEtl.where({ id: ejecucionId }).update({
        estado: 'completed',
        finalizadoEn: ahoraUtc(),
        filasTotales: filasProcesadas,
        filasProcesadas,
        filasInsertadas: filasProcesadas,
        filasDescartadas: 0,
        checksumFuente: checksum,
        uriFuente: uri,
      });
      await tx.orm.public.EventoEjecucionEtl.create({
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
    await this.prisma.models.RevisionActividad.where({
      id: ejecucionId,
    }).update({
      estado: 'rechazada',
      filasProcesadas,
      filasDescartadas,
      actualizadoEn: ahoraUtc(),
    });
    await this.prisma.models.EjecucionEtl.where({ id: ejecucionId }).update({
      filasTotales: filasProcesadas + filasDescartadas,
      filasProcesadas,
      filasInsertadas: filasProcesadas,
      filasDescartadas,
    });
  }

  async revisiones(periodo: string) {
    const mes = periodo + '-01';
    const [revisiones, publicacion] = await Promise.all([
      this.prisma.models.RevisionActividad.where({ periodo: mes })
        .orderBy((revision) => revision.actualizadoEn.desc())
        .limit(20)
        .all(),
      this.prisma.models.PublicacionActividad.select('revisionId').first({
        periodo: mes,
      }),
    ]);
    return revisiones.map(({ actualizadoEn, ...revision }) => ({
      ...revision,
      actualizadoEn: timestampToJson(actualizadoEn),
      vigente: publicacion ? publicacion.revisionId === revision.id : null,
    }));
  }

  // --- Consulta de la publicación vigente ---

  /** Lee la revisión publicada del mes; null si todavía no hay publicación. */
  async leerPublicacion(dto: FiltroActividad, conectividad: boolean) {
    const { db, models } = this.prisma;
    const periodo = dto.periodo + '-01';
    const publicacion = await models.PublicacionActividad.where({ periodo })
      .include('revision')
      .first();
    if (!publicacion) return null;

    const revision = publicacion.revision;
    const offset = (dto.pagina - 1) * dto.limite;
    const tablas = db.sql.public;
    const filtrados = tablas.movimientos_aeropuerto
      .select()
      .where((m, sql) =>
        sql.and(
          sql.eq(m.revision_id, revision.id),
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
            tablas.actividad_publicaciones
              .lateralJoin('totalConexiones', (lateral) =>
                lateral
                  .from(conexiones.as('conexiones'))
                  .select('total', (_m, sql) => sql.count()),
              )
              .select('total')
              .where((p, sql) => sql.eq(p.periodo, periodo))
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
    const periodo = dto.periodo + '-01';
    // Códigos únicos (origen y destino) de la revisión publicada del mes; la
    // página se aplica dentro del lateral y el total se cuenta sin ella.
    const codigosPublicados = (paginar: boolean) =>
      tablas.actividad_publicaciones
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
              sql.eq(f.filaAnac.revision_id, f.publicacion.revision_id),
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
            tablas.identidades_aeropuerto_fuente.as('identidad'),
            (f, sql) =>
              sql.and(
                sql.eq(f.identidad.fuente, 'ANAC'),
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
          .where((f, sql) => sql.eq(f.publicacion.periodo, periodo))
          .orderBy('codigo')
          .build(),
      ),
      db.query(
        codigosPublicados(false)
          .select('total', (_f, sql) => sql.count())
          .where((f, sql) => sql.eq(f.publicacion.periodo, periodo))
          .build(),
      ),
    ]);
    return { datos, total };
  }

  aeropuertoActivo(id: string) {
    return this.prisma.models.Aeropuerto.first({ id, archivadoEn: null });
  }

  async vincularIdentidad(codigo: string, aeropuertoId: string) {
    await this.prisma.models.IdentidadAeropuertoFuente.upsert({
      create: {
        fuente: 'ANAC',
        identificador: codigo,
        aeropuertoId,
        observacion: {},
      },
      update: { aeropuertoId },
    });
  }
}
