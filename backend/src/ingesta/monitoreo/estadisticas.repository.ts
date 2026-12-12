import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infraestructura/postgres/prisma.service.js';

export interface TotalesSistema {
  vuelos: number;
  rutas: number;
  rutasConMetricaOtp: number;
  aeropuertos: number;
  aerolineas: number;
  paises: number;
  metricasRuta: number;
}

export interface AporteFuente {
  proveedor: string;
  /** Filas insertadas por las ejecuciones hoy vigentes (publicadas) de la fuente. */
  registros: number;
  publicaciones: number;
  ultimoPeriodo: string | null;
  ultimaPublicacion: string | null;
}

export interface UltimaEjecucionFuente {
  proveedor: string;
  ejecucionId: string;
  estado: string;
  creadoEn: string;
  finalizadoEn: string | null;
}

export interface TablaAlmacenamiento {
  tabla: string;
  /** Datos, índices y TOAST de la tabla. */
  bytes: number;
  /** Estimación de PostgreSQL (último ANALYZE); exacta no hace falta para dimensionar. */
  filasEstimadas: number;
}

export interface AlmacenamientoSistema {
  baseBytes: number;
  tablas: TablaAlmacenamiento[];
}

/** Cifras agregadas del sistema; solo lectura. */
@Injectable()
export class EstadisticasRepository {
  constructor(private readonly prisma: PrismaService) {}

  async totales(): Promise<TotalesSistema> {
    const { models, db } = this.prisma;
    const [
      vuelos,
      aeropuertos,
      aerolineas,
      rutas,
      metricas,
      conMetrica,
      paises,
    ] = await Promise.all([
      models.Vuelo.aggregate((v) => ({ total: v.count() })),
      models.Aeropuerto.where({ archivadoEn: null }).aggregate((a) => ({
        total: a.count(),
      })),
      models.Aerolinea.where({ archivadoEn: null }).aggregate((a) => ({
        total: a.count(),
      })),
      models.Ruta.where({ archivadoEn: null }).aggregate((r) => ({
        total: r.count(),
      })),
      models.MetricaRuta.aggregate((m) => ({ total: m.count() })),
      db.query(
        db.raw.sql`
            SELECT COUNT(*)::int4 AS total FROM rutas r
            WHERE r.archivado_en IS NULL AND EXISTS (
              SELECT 1 FROM metricas_ruta m
              WHERE m.origen_id = r.origen_id AND m.destino_id = r.destino_id)
          `
          .returnsRow({ total: 'pg/int4@1' })
          .build(),
      ),
      models.Pais.aggregate((p) => ({ total: p.count() })),
    ]);
    return {
      vuelos: Number(vuelos.total),
      rutas: Number(rutas.total),
      rutasConMetricaOtp: Number(conMetrica[0]?.total ?? 0),
      aeropuertos: Number(aeropuertos.total),
      aerolineas: Number(aerolineas.total),
      paises: Number(paises.total),
      metricasRuta: Number(metricas.total),
    };
  }

  async aportes(): Promise<AporteFuente[]> {
    const { db } = this.prisma;
    const filas = await db.query(
      db.raw.sql`
        SELECT s.proveedor::text AS proveedor,
          COALESCE(SUM(e.filas_insertadas), 0)::text AS registros,
          COUNT(*)::int4 AS publicaciones,
          MAX(p.periodo) AS "ultimoPeriodo",
          MAX(p.publicado_en)::text AS "ultimaPublicacion"
        FROM publicaciones p
        JOIN servicios s ON s.id = p.servicio_id
        JOIN ejecuciones e ON e.id = p.ejecucion_id
        GROUP BY s.proveedor
      `
        .returnsRow({
          proveedor: 'pg/text@1',
          registros: 'pg/text@1',
          publicaciones: 'pg/int4@1',
          ultimoPeriodo: { codecId: 'pg/text@1', nullable: true },
          ultimaPublicacion: { codecId: 'pg/text@1', nullable: true },
        })
        .build(),
    );
    return filas.map((fila) => ({
      ...fila,
      registros: Number(fila.registros),
    }));
  }

  /** Ejecución más reciente de cada proveedor, sin contar los disparos omitidos. */
  async ultimasEjecuciones(): Promise<UltimaEjecucionFuente[]> {
    const { db } = this.prisma;
    return await db.query(
      db.raw.sql`
        SELECT DISTINCT ON (s.proveedor) s.proveedor::text AS proveedor,
          e.id AS "ejecucionId", e.estado::text AS estado,
          e.creado_en::text AS "creadoEn", e.finalizado_en::text AS "finalizadoEn"
        FROM ejecuciones e JOIN servicios s ON s.id = e.servicio_id
        WHERE e.estado <> 'omitted'
        ORDER BY s.proveedor, e.creado_en DESC
      `
        .returnsRow({
          proveedor: 'pg/text@1',
          ejecucionId: 'pg/text@1',
          estado: 'pg/text@1',
          creadoEn: 'pg/text@1',
          finalizadoEn: { codecId: 'pg/text@1', nullable: true },
        })
        .build(),
    );
  }

  /** Tamaño de la base y de sus 8 tablas más pesadas (RF-06.2); el resto queda en el total. */
  async almacenamiento(): Promise<AlmacenamientoSistema> {
    const { db } = this.prisma;
    const [base, tablas] = await Promise.all([
      db.query(
        db.raw.sql`SELECT pg_database_size(current_database())::text AS bytes`
          .returnsRow({ bytes: 'pg/text@1' })
          .build(),
      ),
      db.query(
        db.raw.sql`
          SELECT c.relname::text AS tabla,
            pg_total_relation_size(c.oid)::text AS bytes,
            GREATEST(c.reltuples, 0)::int8::text AS filas
          FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = 'public' AND c.relkind = 'r'
          ORDER BY pg_total_relation_size(c.oid) DESC
          LIMIT 8
        `
          .returnsRow({
            tabla: 'pg/text@1',
            bytes: 'pg/text@1',
            filas: 'pg/text@1',
          })
          .build(),
      ),
    ]);
    return {
      baseBytes: Number(base[0]?.bytes ?? 0),
      tablas: tablas.map((fila) => ({
        tabla: fila.tabla,
        bytes: Number(fila.bytes),
        filasEstimadas: Number(fila.filas),
      })),
    };
  }
}
