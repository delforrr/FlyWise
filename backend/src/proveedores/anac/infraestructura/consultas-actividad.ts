import { desplazamiento } from '../../../common/utilidades/paginacion.js';
import {
  funcionSql,
  llamadaSql,
} from '../../../infraestructura/postgres/funciones-sql.js';
import type { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';
import { SERVICIO_ANAC_ID } from '../../../ingesta/servicios/servicios.constants.js';

type Db = PrismaService['db'];

export interface FiltroActividad {
  periodo: string;
  pagina: number;
  limite: number;
  aeropuerto?: string;
  operador?: string;
  clasificacion?: string;
  calidad?: string;
  movimiento?: string;
}

/** Vista de revisión ANAC (forma histórica de la API) a partir de su ejecución. */
export function revisionDe(job: {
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

/** Movimientos de la revisión que cumplen los filtros; la conectividad solo cuenta despegues. */
function movimientosFiltrados(
  db: Db,
  revisionId: string,
  dto: FiltroActividad,
  conectividad: boolean,
) {
  return db.sql.public.movimientos_aeropuerto
    .select()
    .where((m, sql) =>
      sql.and(
        sql.eq(m.ejecucion_id, revisionId),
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
}

type Filtrados = ReturnType<typeof movimientosFiltrados>;

function agruparConexiones(filtrados: Filtrados) {
  return filtrados
    .select('origen', 'destino', 'operador', 'clasificacion')
    .select('movimientosSalida', (_m, sql) => sql.count())
    .groupBy('origen', 'destino', 'operador', 'clasificacion');
}

function paginaDeMovimientos(
  db: Db,
  filtrados: Filtrados,
  dto: FiltroActividad,
) {
  return db.query(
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
      .offset(desplazamiento(dto))
      .build(),
  );
}

function paginaDeConexiones(
  db: Db,
  conexiones: ReturnType<typeof agruparConexiones>,
  dto: FiltroActividad,
) {
  return db.query(
    conexiones
      .orderBy('origen')
      .orderBy('destino')
      .orderBy('operador')
      .orderBy('clasificacion')
      .limit(dto.limite)
      .offset(desplazamiento(dto))
      .build(),
  );
}

function totalDeConexiones(
  db: Db,
  conexiones: ReturnType<typeof agruparConexiones>,
  periodo: string,
) {
  return db.query(
    db.sql.public.publicaciones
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
  );
}

/** Lee la revisión publicada del mes; null si todavía no hay publicación. */
export async function leerPublicacionAnac(
  prisma: PrismaService,
  dto: FiltroActividad,
  conectividad: boolean,
) {
  const { db, models } = prisma;
  const publicacion = await models.Publicacion.where({
    servicioId: SERVICIO_ANAC_ID,
    periodo: dto.periodo,
  })
    .include('ejecucion')
    .first();
  if (!publicacion) return null;

  const revision = revisionDe(publicacion.ejecucion);
  const filtrados = movimientosFiltrados(db, revision.id, dto, conectividad);
  const porClasificacion = filtrados
    .select('clasificacion', 'movimiento')
    .select('movimientos', (_m, sql) => sql.count())
    .groupBy('clasificacion', 'movimiento')
    .orderBy('clasificacion');
  const conexiones = agruparConexiones(filtrados);

  const [datos, grupos, totalConexiones] = await Promise.all([
    conectividad
      ? paginaDeConexiones(db, conexiones, dto)
      : paginaDeMovimientos(db, filtrados, dto),
    db.query(porClasificacion.build()),
    conectividad ? totalDeConexiones(db, conexiones, dto.periodo) : [],
  ]);
  return { revision, datos, grupos, totalConexiones };
}

/**
 * Códigos únicos (origen y destino) de la revisión publicada del mes; la página
 * se aplica dentro del lateral y el total se cuenta sin ella.
 */
function codigosPublicados(
  db: Db,
  dto: Pick<FiltroActividad, 'pagina' | 'limite'>,
  paginar: boolean,
) {
  const tablas = db.sql.public;
  return tablas.publicaciones
    .as('publicacion')
    .lateralJoin('codigos', (lateral) => {
      const codigos = lateral
        .from(tablas.movimientos_aeropuerto.as('filaAnac'))
        .select('codigo', ({ filaAnac }) =>
          funcionSql(
            'jsonb_array_elements_text',
            [
              llamadaSql('jsonb_build_array', [
                filaAnac.origen.buildAst(),
                filaAnac.destino.buildAst(),
              ]),
            ],
            filaAnac.origen.returnType,
          ),
        )
        .where((f, sql) =>
          sql.eq(f.filaAnac.ejecucion_id, f.publicacion.ejecucion_id),
        )
        .distinct()
        .orderBy('codigo');
      return paginar
        ? codigos.limit(dto.limite).offset(desplazamiento(dto))
        : codigos;
    });
}

export async function correspondenciasAnac(
  prisma: PrismaService,
  dto: Pick<FiltroActividad, 'periodo' | 'pagina' | 'limite'>,
) {
  const { db } = prisma;
  const tablas = db.sql.public;
  const { periodo } = dto;
  const [datos, [{ total }]] = await Promise.all([
    db.query(
      codigosPublicados(db, dto, true)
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
      codigosPublicados(db, dto, false)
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
