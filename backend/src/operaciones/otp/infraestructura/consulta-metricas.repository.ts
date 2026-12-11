import { desplazamiento } from '../../../common/utilidades/paginacion.js';
import { funcionSql } from '../../../infraestructura/postgres/funciones-sql.js';
import type { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';
import {
  demoraPromedioMin,
  elegiblesOtp,
  porcentajeOtp,
  tasaCancelacion,
} from '../dominio/otp.js';
import type { ParRutaDto } from '../dto/consulta-mapa.dto.js';
import type { ConsultaMetricasDto } from '../dto/consulta-metricas.dto.js';

type Db = PrismaService['db'];

/** Métricas del mes que cumplen los filtros; las lecturas públicas excluyen lo no publicado. */
function consultaBase(
  db: Db,
  consulta: ConsultaMetricasDto,
  administrativo: boolean,
) {
  const { periodo, origenId, destinoId, aerolineaId } = consulta;
  const fecha = periodo + '-01';
  return db.sql.public.metricas_ruta
    .select()
    .where((m, sql) =>
      sql.and(
        sql.eq(m.periodo, fecha),
        ...(origenId ? [sql.eq(m.origen_id, origenId)] : []),
        ...(destinoId ? [sql.eq(m.destino_id, destinoId)] : []),
        ...(aerolineaId ? [sql.eq(m.aerolinea_id, aerolineaId)] : []),
        ...(!administrativo
          ? [sql.ne(m.actualizado_en, null), sql.gt(m.vuelos_totales, 0)]
          : []),
      ),
    );
}

type Base = ReturnType<typeof consultaBase>;

function soloPares(base: Base, pares: ParRutaDto[]) {
  return base.where((m, sql) =>
    sql.or(
      ...pares.map((par) =>
        sql.and(
          sql.eq(m.origen_id, par.origenId),
          sql.eq(m.destino_id, par.destinoId),
        ),
      ),
    ),
  );
}

function porPar(query: Base) {
  return query.select((m) => ({
    origenId: m.origen_id,
    destinoId: m.destino_id,
  }));
}

function sumasPorPar(
  query: Base,
  administrativo: boolean,
  { pagina, limite }: { pagina: number; limite: number },
) {
  return porPar(query)
    .select((m, sql) => ({
      vuelosTotales: sql.sum(m.vuelos_totales),
      vuelosCancelados: sql.sum(m.vuelos_cancelados),
      vuelosDesviados: sql.sum(m.vuelos_desviados),
      vuelosPuntuales: sql.sum(m.vuelos_puntuales),
      vuelosSinEvidencia: sql.sum(m.vuelos_sin_evidencia),
      vuelosSinEstado: sql.sum(m.vuelos_sin_estado),
      demoraLlegadaTotalMinutos: sql.sum(m.demora_llegada_total_minutos),
      actualizadoEn: sql.min(m.actualizado_en),
      ...(administrativo && {
        errorActualizacion: sql.max(m.error_actualizacion),
        pendiente: funcionSql(
          'bool_or',
          [m.pendiente.buildAst()],
          m.pendiente.returnType,
        ),
      }),
      fuentes: funcionSql(
        'jsonb_agg',
        [m.fuentes.buildAst()],
        m.fuentes.returnType,
      ),
    }))
    .groupBy('origenId', 'destinoId')
    .orderBy('origenId')
    .orderBy('destinoId')
    .limit(limite)
    .offset(desplazamiento({ pagina, limite }));
}

function contarPares(db: Db, query: Base, fecha: string) {
  return db.query(
    db.sql.public.metricas_ruta
      .as('metrica')
      .lateralJoin('resumen', (lateral) =>
        lateral
          .from(porPar(query).groupBy('origenId', 'destinoId').as('pares'))
          .select('total', (_m, sql) => sql.count()),
      )
      .select('total')
      .where((m, sql) => sql.eq(m.metrica.periodo, fecha))
      .limit(1)
      .build(),
  );
}

function leerSumas(
  db: Db,
  query: Base,
  administrativo: boolean,
  paginacion: { pagina: number; limite: number },
) {
  return db.query(sumasPorPar(query, administrativo, paginacion).build());
}

type FilaAgregada = Awaited<ReturnType<typeof leerSumas>>[number];

interface ContextoFila {
  periodo: string;
  aerolineaId: string | undefined;
  administrativo: boolean;
}

/** Contadores sumados de un conjunto de métricas; null cuando no hay filas que sumar. */
export interface ContadoresAgregados {
  vuelosTotales: number | null;
  vuelosCancelados: number | null;
  vuelosDesviados: number | null;
  vuelosPuntuales: number | null;
  vuelosSinEvidencia: number | null;
  vuelosSinEstado: number | null;
  demoraLlegadaTotalMinutos: number | bigint | string | null;
}

/** Indicadores derivados de los contadores agregados de un par. */
export function indicadores(row: ContadoresAgregados) {
  const vuelosTotales = row.vuelosTotales ?? 0;
  const vuelosCancelados = row.vuelosCancelados ?? 0;
  const vuelosSinEstado = row.vuelosSinEstado ?? 0;
  const vuelosElegiblesOtp = elegiblesOtp(
    vuelosTotales,
    vuelosCancelados,
    row.vuelosSinEvidencia ?? 0,
  );
  return {
    vuelosOperados: vuelosTotales - vuelosCancelados - vuelosSinEstado,
    vuelosElegiblesOtp,
    otp15: porcentajeOtp(row.vuelosPuntuales ?? 0, vuelosElegiblesOtp),
    tasaCancelacion: tasaCancelacion(
      vuelosTotales,
      vuelosCancelados,
      vuelosSinEstado,
    ),
    demoraPromedioMin: demoraPromedioMin(
      Number(row.demoraLlegadaTotalMinutos ?? 0),
      vuelosElegiblesOtp,
      row.vuelosDesviados ?? 0,
    ),
  };
}

function aMetrica(row: FilaAgregada, contexto: ContextoFila) {
  return {
    origenId: row.origenId,
    destinoId: row.destinoId,
    vuelosTotales: row.vuelosTotales ?? 0,
    vuelosCancelados: row.vuelosCancelados ?? 0,
    vuelosDesviados: row.vuelosDesviados ?? 0,
    vuelosPuntuales: row.vuelosPuntuales ?? 0,
    demoraLlegadaTotalMinutos: Number(row.demoraLlegadaTotalMinutos),
    ...(contexto.administrativo && {
      pendiente: row.pendiente,
      errorActualizacion: row.errorActualizacion,
    }),
    actualizadoEn: row.actualizadoEn,
    periodo: contexto.periodo,
    aerolineaId: contexto.aerolineaId ?? null,
    vuelosSinEvidencia: row.vuelosSinEvidencia ?? 0,
    ...indicadores(row),
    fuentes: [...new Set((row.fuentes as string[][]).flat())].sort(),
  };
}

/**
 * Una página sin filas no distingue "sin datos" de "página fuera de rango": en el
 * segundo caso se recuenta sin el filtro de pares, como siempre.
 */
async function totalDePares(
  db: Db,
  {
    conteo,
    base,
    fecha,
  }: { conteo: { total: number }[]; base: Base; fecha: string },
  { fueraDeRango }: { fueraDeRango: boolean },
) {
  if (fueraDeRango) return (await contarPares(db, base, fecha))[0]?.total ?? 0;
  return conteo[0]?.total ?? 0;
}

/** Métricas mensuales agregadas por par dirigido, paginadas, con el total de pares. */
export async function consultarMetricas(
  prisma: PrismaService,
  consulta: ConsultaMetricasDto,
  pares?: ParRutaDto[],
  administrativo = false,
) {
  const { periodo, aerolineaId, pagina, limite } = consulta;
  const { db } = prisma;
  if (pares?.length === 0) return { datos: [], total: 0, pagina, limite };
  const base = consultaBase(db, consulta, administrativo);
  const filtradas = pares ? soloPares(base, pares) : base;
  const fecha = periodo + '-01';
  const [rows, conteo] = await Promise.all([
    leerSumas(db, filtradas, administrativo, { pagina, limite }),
    contarPares(db, filtradas, fecha),
  ]);
  const datos = rows.map((row) =>
    aMetrica(row, { periodo, aerolineaId, administrativo }),
  );
  const total = await totalDePares(
    db,
    { conteo, base, fecha },
    {
      fueraDeRango: Boolean(pares) && !rows.length && pagina > 1,
    },
  );
  return { datos, total, pagina, limite };
}
