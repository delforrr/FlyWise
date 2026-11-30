import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { FunctionCallExpr } from '@prisma/orm-postgres/relational-core/ast';
import { ExpressionImpl } from '@prisma/orm-postgres/relational-core/expression';
import type { IndicadorNativo } from '../../adapters/eurocontrol/eurocontrol-workbook.js';
import type { ProductoEurocontrol } from '../../adapters/eurocontrol/eurocontrol-source.js';
import { PrismaService } from '../../infrastructure/postgres/prisma.service.js';
import {
  ahoraUtc,
  timestampToJson,
  ultimoDiaDelMes,
} from '../../infrastructure/postgres/timestamp.js';

interface FiltroIndicadores {
  producto?: ProductoEurocontrol;
  ambito?: string;
  entidad?: string;
  granularidad?: string;
  mes?: string;
  instantaneaId?: string;
  pagina: number;
  limite: number;
}

interface PublicacionInstantanea {
  instantaneaId: string;
  ejecucionId: string;
  intento: number;
  checksum: string;
  aviso: string;
  metodologia: string[][];
  total: number;
}

const fuenteDe = (producto: string) => `EUROCONTROL:${producto}`;

/** Persistencia de indicadores externos, instantáneas y ejecuciones EUROCONTROL. */
@Injectable()
export class IndicadoresStore {
  constructor(private readonly prisma: PrismaService) {}

  async fuentes() {
    const { db, models } = this.prisma;
    const programaciones = await models.EurocontrolProgramacion.select(
      'producto',
      'pausado',
    )
      .orderBy((p) => p.producto.asc())
      .all();
    const tablas = db.sql.public;
    return Promise.all(
      programaciones.map(async (programacion) => {
        const [ejecucion] = await db.query(
          tablas.ejecuciones_etl
            .as('ejecucion')
            .outerLateralJoin('registro', (lateral) =>
              lateral
                .from(tablas.eventos_ejecucion_etl.as('evento'))
                .select('creado_en', (f, sql) => sql.min(f.evento.creado_en))
                .where((f, sql) =>
                  sql.and(
                    sql.eq(f.evento.ejecucion_id, f.ejecucion.id),
                    sql.eq(f.evento.intento, 0),
                  ),
                ),
            )
            .select(
              'id',
              'fuente',
              'estado',
              'intento',
              'filas_totales',
              'filas_procesadas',
              'filas_insertadas',
              'filas_descartadas',
              'iniciado_en',
              'finalizado_en',
              'mensaje_error',
              'proceso_id',
              'solicitante_id',
              'instantanea_configuracion',
              'uri_fuente',
              'checksum_fuente',
            )
            .where((f, sql) =>
              sql.eq(f.ejecucion.fuente, fuenteDe(programacion.producto)),
            )
            .orderBy(
              (f) =>
                new ExpressionImpl(
                  FunctionCallExpr.of('coalesce', [
                    f.registro.creado_en.buildAst(),
                    f.ejecucion.iniciado_en.buildAst(),
                  ]),
                  f.ejecucion.iniciado_en.returnType,
                ),
              { direction: 'desc', nulls: 'last' },
            )
            .orderBy('id', { direction: 'desc' })
            .limit(1)
            .build(),
        );
        return {
          ...programacion,
          // La consulta lateral devuelve columnas SQL; la API expone camelCase
          // como el resto de las ejecuciones.
          ultimaEjecucion: ejecucion
            ? {
                id: ejecucion.id,
                fuente: ejecucion.fuente,
                estado: ejecucion.estado,
                intento: ejecucion.intento,
                filasTotales: ejecucion.filas_totales,
                filasProcesadas: ejecucion.filas_procesadas,
                filasInsertadas: ejecucion.filas_insertadas,
                filasDescartadas: ejecucion.filas_descartadas,
                iniciadoEn:
                  ejecucion.iniciado_en &&
                  timestampToJson(ejecucion.iniciado_en),
                finalizadoEn:
                  ejecucion.finalizado_en &&
                  timestampToJson(ejecucion.finalizado_en),
                mensajeError: ejecucion.mensaje_error,
                procesoId: ejecucion.proceso_id,
                solicitanteId: ejecucion.solicitante_id,
                instantaneaConfiguracion: ejecucion.instantanea_configuracion,
                uriFuente: ejecucion.uri_fuente,
                checksumFuente: ejecucion.checksum_fuente,
              }
            : null,
        };
      }),
    );
  }

  async actualizarProgramacion(
    producto: ProductoEurocontrol,
    pausado: boolean,
  ) {
    await this.prisma.models.EurocontrolProgramacion.where({ producto }).update(
      { pausado, actualizadoEn: ahoraUtc() },
    );
  }

  /** `undefined` si el producto no tiene programación. */
  async programacionPausada(producto: ProductoEurocontrol) {
    const state = await this.prisma.models.EurocontrolProgramacion.where({
      producto,
    })
      .select('pausado')
      .first();
    return state?.pausado;
  }

  /** Página de ejecuciones sin terminar, ordenadas por id y posteriores a `cursor`. */
  ejecucionesPendientes(producto: ProductoEurocontrol, cursor: string) {
    return this.prisma.models.EjecucionEtl.where({ fuente: fuenteDe(producto) })
      .where((row) => row.estado.in(['pending', 'running']))
      .where((row) => row.id.gt(cursor))
      .select('id')
      .orderBy((row) => row.id.asc())
      .limit(100)
      .all();
  }

  buscarEjecucion(id: string) {
    return this.prisma.models.EjecucionEtl.first({ id });
  }

  /** Crea la ejecución pendiente y su evento inicial en una sola transacción. */
  crearEjecucion(
    producto: ProductoEurocontrol,
    uriFuente: string,
    solicitanteId?: string,
  ) {
    return this.prisma.db.transaction(async (tx) => {
      const job = await tx.orm.public.EjecucionEtl.create({
        fuente: fuenteDe(producto),
        estado: 'pending',
        solicitanteId,
        uriFuente,
      });
      await tx.orm.public.EventoEjecucionEtl.create({
        ejecucionId: job.id,
        intento: 0,
        nivel: 'info',
        mensaje: 'Ejecución EUROCONTROL solicitada',
        creadoEn: ahoraUtc(),
      });
      return job;
    });
  }

  async marcarFallida(id: string, mensajeError: string) {
    await this.prisma.models.EjecucionEtl.where({ id }).update({
      estado: 'failed',
      mensajeError,
    });
  }

  async iniciarEjecucion(id: string, intento: number, producto: string) {
    await this.prisma.models.EjecucionEtl.where({ id }).update({
      estado: 'running',
      iniciadoEn: ahoraUtc(),
      finalizadoEn: null,
      intento,
      mensajeError: null,
      filasTotales: 0,
      filasProcesadas: 0,
      filasInsertadas: 0,
      filasDescartadas: 0,
    });
    await this.prisma.models.EventoEjecucionEtl.create({
      ejecucionId: id,
      intento,
      nivel: 'info',
      mensaje: `Inicio EUROCONTROL ${producto}; intento ${intento}`,
    });
  }

  async fallarEjecucion(id: string, intento: number, mensaje: string) {
    await this.prisma.models.EjecucionEtl.where({ id }).update({
      estado: 'failed',
      finalizadoEn: ahoraUtc(),
      mensajeError: mensaje,
    });
    await this.prisma.models.EventoEjecucionEtl.create({
      ejecucionId: id,
      intento,
      nivel: 'error',
      mensaje: `No se publicó la cobertura parcial: ${mensaje}`,
    });
  }

  /**
   * Crea (o reutiliza) la instantánea de la ejecución. Si aún no está publicada,
   * vacía sus indicadores para que el reintento no los duplique.
   */
  async prepararInstantanea(
    ejecucionId: string,
    producto: ProductoEurocontrol,
    checksum: string,
    uri: string,
  ) {
    const { InstantaneaIndicador, IndicadorExterno } = this.prisma.models;
    await InstantaneaIndicador.createAndCount(
      [{ id: randomUUID(), producto, ejecucionId, checksum, uri }],
      { onConflict: 'skip' },
    );
    const snapshot = await InstantaneaIndicador.select(
      'id',
      'publicada',
    ).firstOrThrow({ ejecucionId });
    if (!snapshot.publicada)
      await IndicadorExterno.where({
        instantaneaId: snapshot.id,
      }).deleteAndCount();
    return snapshot;
  }

  /** Guarda un lote de indicadores y deja el progreso acumulado en la ejecución. */
  async guardarLote(
    ejecucionId: string,
    instantaneaId: string,
    filas: IndicadorNativo[],
    procesadas: number,
  ) {
    await this.prisma.models.IndicadorExterno.createAndCount(
      filas.map((fila) => ({ ...fila, instantaneaId })),
    );
    await this.prisma.models.EjecucionEtl.where({ id: ejecucionId }).update({
      filasTotales: procesadas,
      filasProcesadas: procesadas,
      filasInsertadas: procesadas,
    });
  }

  /** Publica la instantánea y completa la ejecución de forma atómica. */
  publicar(datos: PublicacionInstantanea) {
    return this.prisma.db.transaction(async (tx) => {
      await tx.orm.public.InstantaneaIndicador.where({
        id: datos.instantaneaId,
      }).update({
        publicada: true,
        creadoEn: ahoraUtc(),
        checksum: datos.checksum,
        aviso: datos.aviso,
        metodologia: datos.metodologia,
      });
      await tx.orm.public.EjecucionEtl.where({ id: datos.ejecucionId }).update({
        estado: 'completed',
        finalizadoEn: ahoraUtc(),
        checksumFuente: datos.checksum,
        filasTotales: datos.total,
        filasProcesadas: datos.total,
        filasInsertadas: datos.total,
      });
      await tx.orm.public.EventoEjecucionEtl.create({
        ejecucionId: datos.ejecucionId,
        intento: datos.intento,
        nivel: 'success',
        mensaje: `Instantánea completa: ${datos.total} indicadores nativos, 0 descartes`,
      });
    });
  }

  async listar(query: FiltroIndicadores) {
    const { producto, ambito, entidad, granularidad, mes, instantaneaId } =
      query;
    const vacio = {
      datos: [],
      total: 0,
      pagina: query.pagina,
      limite: query.limite,
    };
    if (mes?.startsWith('0000-')) return vacio;

    const { InstantaneaIndicador, IndicadorExterno } = this.prisma.models;
    const instantaneas = await InstantaneaIndicador.where({
      publicada: true,
      ...(producto && { producto }),
      ...(instantaneaId && { id: instantaneaId }),
    })
      .orderBy([
        (i) => i.producto.asc(),
        (i) => i.creadoEn.desc(),
        (i) => i.id.desc(),
      ])
      .distinctOn('producto')
      .all();
    if (!instantaneas.length) return vacio;

    const porId = new Map(instantaneas.map((i) => [i.id, i]));
    let filtrados = IndicadorExterno.where({
      ...(ambito && { ambito }),
      ...(entidad && { entidad }),
      ...(granularidad && { granularidad }),
    }).where((i) => i.instantaneaId.in([...porId.keys()]));
    if (mes) {
      const desde = mes + '-01';
      filtrados = filtrados
        .where((i) => i.hasta.gte(desde))
        .where((i) => i.hasta.lte(ultimoDiaDelMes(desde)));
    }

    const [pagina, { total }] = await Promise.all([
      filtrados
        .orderBy([
          (i) => i.hasta.desc(),
          (i) => i.ambito.asc(),
          (i) => i.entidad.asc(),
          (i) => i.granularidad.asc(),
          (i) => i.instantaneaId.asc(),
        ])
        .offset((query.pagina - 1) * query.limite)
        .limit(query.limite)
        .all(),
      filtrados.aggregate((i) => ({ total: i.count() })),
    ]);
    return {
      total,
      pagina: query.pagina,
      limite: query.limite,
      datos: pagina.map((indicador) => {
        const instantanea = porId.get(indicador.instantaneaId)!;
        return {
          ...indicador,
          producto: instantanea.producto,
          fuente: 'EUROCONTROL',
          atribucion: instantanea.atribucion,
          aviso: instantanea.aviso,
          metodologia: instantanea.metodologia,
          uri: instantanea.uri,
          actualizadoEn: timestampToJson(instantanea.creadoEn),
        };
      }),
    };
  }

  async instantaneas(query: FiltroIndicadores) {
    let publicadas = this.prisma.models.InstantaneaIndicador.where({
      publicada: true,
    });
    if (query.producto)
      publicadas = publicadas.where({ producto: query.producto });
    const [pagina, { total }] = await Promise.all([
      publicadas
        .select('id', 'producto', 'creadoEn', 'checksum', 'ejecucionId')
        .orderBy([(i) => i.creadoEn.desc(), (i) => i.id.desc()])
        .offset((query.pagina - 1) * query.limite)
        .limit(query.limite)
        .all(),
      publicadas.aggregate((i) => ({ total: i.count() })),
    ]);
    return {
      total,
      pagina: query.pagina,
      limite: query.limite,
      datos: pagina.map(({ creadoEn, ...fila }) => ({
        ...fila,
        actualizadoEn: timestampToJson(creadoEn),
      })),
    };
  }
}
