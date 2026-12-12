import { desplazamiento } from '../../../common/utilidades/paginacion.js';
import { funcionSql } from '../../../infraestructura/postgres/funciones-sql.js';
import type { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';
import type { ConsultaTramosDto } from '../dto/consulta-tramos.dto.js';
import { indicadores } from './consulta-metricas.repository.js';

type Db = PrismaService['db'];

/** Rango de `periodo` (siempre día 1) que cubre un mes o un año completo. */
function rangoDePeriodo(periodo: string) {
  return periodo.length === 4
    ? { desde: `${periodo}-01-01`, hasta: `${periodo}-12-01` }
    : { desde: `${periodo}-01`, hasta: `${periodo}-01` };
}

/** Métricas de un proveedor que cumplen los filtros; incluye lo aún no publicado. */
function consultaBase(db: Db, consulta: ConsultaTramosDto, fuente: string) {
  const { periodo, origenId, destinoId, aerolineaId } = consulta;
  const { desde, hasta } = rangoDePeriodo(periodo);
  return db.sql.public.metricas_ruta
    .select()
    .where((m, sql) =>
      sql.and(
        sql.gte(m.periodo, desde),
        sql.lte(m.periodo, hasta),
        sql.raw`${m.fuentes} @> ${JSON.stringify([fuente])}::jsonb`.returns(
          'pg/bool@1',
        ),
        ...(origenId ? [sql.eq(m.origen_id, origenId)] : []),
        ...(destinoId ? [sql.eq(m.destino_id, destinoId)] : []),
        ...(aerolineaId ? [sql.eq(m.aerolinea_id, aerolineaId)] : []),
      ),
    );
}

type Base = ReturnType<typeof consultaBase>;

function porTramo(query: Base) {
  return query.select((m) => ({
    origenId: m.origen_id,
    destinoId: m.destino_id,
    aerolineaId: m.aerolinea_id,
  }));
}

function sumasPorTramo(
  query: Base,
  { pagina, limite }: { pagina: number; limite: number },
) {
  return porTramo(query)
    .select((m, sql) => ({
      vuelosTotales: sql.sum(m.vuelos_totales),
      vuelosCancelados: sql.sum(m.vuelos_cancelados),
      vuelosDesviados: sql.sum(m.vuelos_desviados),
      vuelosPuntuales: sql.sum(m.vuelos_puntuales),
      vuelosSinEvidencia: sql.sum(m.vuelos_sin_evidencia),
      vuelosSinEstado: sql.sum(m.vuelos_sin_estado),
      demoraLlegadaTotalMinutos: sql.sum(m.demora_llegada_total_minutos),
      fuentes: funcionSql(
        'jsonb_agg',
        [m.fuentes.buildAst()],
        m.fuentes.returnType,
      ),
    }))
    .groupBy('origenId', 'destinoId', 'aerolineaId')
    .orderBy('origenId')
    .orderBy('destinoId')
    .orderBy('aerolineaId')
    .limit(limite)
    .offset(desplazamiento({ pagina, limite }));
}

function contarTramos(db: Db, query: Base, periodo: string) {
  const { desde, hasta } = rangoDePeriodo(periodo);
  return db.query(
    db.sql.public.metricas_ruta
      .as('metrica')
      .lateralJoin('resumen', (lateral) =>
        lateral
          .from(
            porTramo(query)
              .groupBy('origenId', 'destinoId', 'aerolineaId')
              .as('tramos'),
          )
          .select('total', (_m, sql) => sql.count()),
      )
      .select('total')
      .where((m, sql) =>
        sql.and(
          sql.gte(m.metrica.periodo, desde),
          sql.lte(m.metrica.periodo, hasta),
        ),
      )
      .limit(1)
      .build(),
  );
}

type FilaTramo = Awaited<ReturnType<typeof leerTramos>>[number];

interface Referencias {
  codigos: Map<string, string | null>;
  lineas: Map<
    string,
    { nombre: string; iata: string | null; icao: string | null }
  >;
}

/** Los contadores sin filas que sumar (null) valen cero. */
function contadores(fila: FilaTramo) {
  return {
    vuelosTotales: fila.vuelosTotales ?? 0,
    vuelosCancelados: fila.vuelosCancelados ?? 0,
    vuelosDesviados: fila.vuelosDesviados ?? 0,
    vuelosPuntuales: fila.vuelosPuntuales ?? 0,
    vuelosSinEvidencia: fila.vuelosSinEvidencia ?? 0,
  };
}

function aTramo(fila: FilaTramo, { codigos, lineas }: Referencias) {
  const linea = lineas.get(fila.aerolineaId);
  return {
    origenId: fila.origenId,
    destinoId: fila.destinoId,
    aerolineaId: fila.aerolineaId,
    origen: codigos.get(fila.origenId) ?? null,
    destino: codigos.get(fila.destinoId) ?? null,
    aerolinea: linea?.nombre ?? null,
    aerolineaCodigo: linea?.iata ?? linea?.icao ?? null,
    ...contadores(fila),
    ...indicadores(fila),
    fuentes: [...new Set((fila.fuentes as string[][]).flat())].sort(),
  };
}

function leerTramos(
  db: Db,
  base: Base,
  paginacion: { pagina: number; limite: number },
) {
  return db.query(sumasPorTramo(base, paginacion).build());
}

/**
 * Métricas de un proveedor por tramo y aerolínea, sumadas sobre el mes o el año pedido,
 * con los códigos de aeropuertos y el nombre de la aerolínea.
 */
export async function consultarTramosDeFuente(
  prisma: PrismaService,
  consulta: ConsultaTramosDto,
  fuente: string,
) {
  const { db } = prisma;
  const { pagina, limite, periodo } = consulta;
  const base = consultaBase(db, consulta, fuente);
  const [filas, conteo] = await Promise.all([
    leerTramos(db, base, { pagina, limite }),
    contarTramos(db, base, periodo),
  ]);
  const aeropuertoIds = [
    ...new Set(filas.flatMap((f) => [f.origenId, f.destinoId])),
  ];
  const aerolineaIds = [...new Set(filas.map((f) => f.aerolineaId))];
  const [aeropuertos, aerolineas] = await Promise.all([
    aeropuertoIds.length
      ? prisma.models.Aeropuerto.where((a) => a.id.in(aeropuertoIds))
          .select('id', 'iata', 'icao')
          .all()
      : [],
    aerolineaIds.length
      ? prisma.models.Aerolinea.where((a) => a.id.in(aerolineaIds))
          .select('id', 'iata', 'icao', 'nombre')
          .all()
      : [],
  ]);
  const codigos = new Map(aeropuertos.map((a) => [a.id, a.iata ?? a.icao]));
  const lineas = new Map(aerolineas.map((a) => [a.id, a]));
  const datos = filas.map((fila) => aTramo(fila, { codigos, lineas }));
  return { datos, total: conteo[0]?.total ?? 0, pagina, limite };
}
