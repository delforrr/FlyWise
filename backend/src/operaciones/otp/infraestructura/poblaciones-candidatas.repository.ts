import { and, not } from '@prisma/orm-postgres/orm-client';
import type { Transaction } from '../../../infraestructura/postgres/db.js';
import { ultimoDiaDelMes } from '../../../infraestructura/postgres/timestamp.js';
import { admiteFuente } from '../dominio/autoridad-publicacion.js';
import { escribirPublicacion } from './publicacion.repository.js';
import type { Poblacion } from '../aplicacion/recalcular-pendientes.js';

type Clave = Omit<Poblacion, 'periodo'>;
type Tramo = Pick<Clave, 'origenId' | 'destinoId'>;

const LOTE_POBLACIONES = 100;

/** Qué se publica: el mes, la ejecución que lo aporta y la fuente con su autoridad. */
export interface PublicacionCandidata {
  periodo: string;
  ejecucionId: string;
  fuente: string;
}

interface OpcionesPublicacion {
  tramo?: Tramo;
  conservarAusentes?: boolean;
}

/** Siguiente página (por cursor de clave) de poblaciones con vuelos de la ejecución. */
function candidatasDesde(
  tx: Transaction,
  {
    ejecucionId,
    desde,
    hasta,
  }: { ejecucionId: string; desde: string; hasta: string },
  cursor: Clave,
  tramo?: Tramo,
) {
  return tx.query(
    tx.sql.public.vuelos
      .select((v) => ({
        origenId: v.origen_id,
        destinoId: v.destino_id,
        aerolineaId: v.aerolinea_id,
      }))
      .where((v, sql) =>
        sql.and(
          sql.eq(v.ejecucion_id, ejecucionId),
          sql.gte(v.fecha_vuelo, desde),
          sql.lte(v.fecha_vuelo, hasta),
          ...(tramo
            ? [
                sql.eq(v.origen_id, tramo.origenId),
                sql.eq(v.destino_id, tramo.destinoId),
              ]
            : []),
          sql.or(
            sql.gt(v.origen_id, cursor.origenId),
            sql.and(
              sql.eq(v.origen_id, cursor.origenId),
              sql.gt(v.destino_id, cursor.destinoId),
            ),
            sql.and(
              sql.eq(v.origen_id, cursor.origenId),
              sql.eq(v.destino_id, cursor.destinoId),
              sql.gt(v.aerolinea_id, cursor.aerolineaId),
            ),
          ),
        ),
      )
      .groupBy('origenId', 'destinoId', 'aerolineaId')
      .orderBy('origenId')
      .orderBy('destinoId')
      .orderBy('aerolineaId')
      .limit(LOTE_POBLACIONES)
      .build(),
  );
}

/** La fuente publica si la población no tiene métrica o su autoridad la admite. */
async function admitePublicar(
  tx: Transaction,
  clave: Clave,
  { desde, fuente }: { desde: string; fuente: string },
  autorizada: () => boolean,
) {
  const actual = await tx.orm.public.MetricaRuta.where({
    ...clave,
    periodo: desde,
  })
    .select('ejecucionId', 'actualizadoEn', 'vuelosTotales', 'fuentes')
    .include('ejecucion', (e) =>
      e.select('id').include('servicio', (s) => s.select('proveedor')),
    )
    .first();
  return (
    !actual ||
    admiteFuente(
      {
        ejecucionId: actual.ejecucionId,
        actualizada: actual.actualizadoEn !== null,
        fuente: actual.ejecucion?.servicio?.proveedor ?? null,
        vuelosTotales: actual.vuelosTotales,
        fuentes: actual.fuentes,
      },
      fuente,
      autorizada(),
    )
  );
}

export async function publicarPoblacionesCandidatas(
  tx: Transaction,
  { periodo, ejecucionId, fuente }: PublicacionCandidata,
  autorizada: (clave: Clave) => boolean,
  { tramo, conservarAusentes }: OpcionesPublicacion = {},
) {
  const desde = periodo + '-01';
  const hasta = ultimoDiaDelMes(desde);
  const publicar = (clave: Clave) =>
    escribirPublicacion(tx, { ...clave, periodo }, { fuente, ejecucionId });

  let cursor: Clave = { origenId: '', destinoId: '', aerolineaId: '' };
  let publicadas = 0;
  for (;;) {
    const candidatas = await candidatasDesde(
      tx,
      { ejecucionId, desde, hasta },
      cursor,
      tramo,
    );
    for (const clave of candidatas) {
      if (
        !(await admitePublicar(tx, clave, { desde, fuente }, () =>
          autorizada(clave),
        ))
      )
        continue;
      await publicar(clave);
      publicadas++;
    }
    if (candidatas.length < LOTE_POBLACIONES) break;
    cursor = candidatas[candidatas.length - 1];
  }
  if (conservarAusentes) return publicadas;
  return (
    publicadas +
    (await sustituirAusentes(tx, publicar, {
      desde,
      tramo,
      fuente,
      ejecucionId,
    }))
  );
}

/** Una cobertura completa también sustituye poblaciones propias que quedaron vacías. */
async function sustituirAusentes(
  tx: Transaction,
  publicar: (clave: Clave) => Promise<unknown>,
  {
    desde,
    tramo,
    fuente,
    ejecucionId,
  }: { desde: string; tramo?: Tramo; fuente: string; ejecucionId: string },
) {
  const anteriores = tx.orm.public.MetricaRuta.where({
    periodo: desde,
    ...(tramo && { origenId: tramo.origenId, destinoId: tramo.destinoId }),
  })
    .where((m) =>
      and(
        m.ejecucion.some((e) => e.servicio.some({ proveedor: fuente })),
        not(m.ejecucionId.eq(ejecucionId)),
      ),
    )
    .select('origenId', 'destinoId', 'aerolineaId')
    .orderBy([
      (m) => m.origenId.asc(),
      (m) => m.destinoId.asc(),
      (m) => m.aerolineaId.asc(),
    ]);
  let sustituidas = 0;
  for (;;) {
    const ausentes = await anteriores.limit(LOTE_POBLACIONES).all();
    for (const clave of ausentes) await publicar(clave);
    sustituidas += ausentes.length;
    if (ausentes.length < LOTE_POBLACIONES) return sustituidas;
  }
}
