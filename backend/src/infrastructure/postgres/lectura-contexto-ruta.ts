import { Injectable } from '@nestjs/common';
import {
  LecturaContextoRuta,
  type ActividadRuta,
  type PuntualidadAeropuerto,
} from '../../metrics/application/contexto-ruta.js';
import { PrismaService } from './prisma.service.js';
import { ultimoDiaDelMes } from './timestamp.js';
import { SERVICIO_ANAC_ID, SERVICIOS_EUROCONTROL } from './servicios.js';

/**
 * Contexto de ruta respaldado por las publicaciones de ANAC (actividad) y del
 * producto `stakeholder` de EUROCONTROL (puntualidad de llegada, `ARR_PUN`).
 */
@Injectable()
export class LecturaContextoRutaPostgres extends LecturaContextoRuta {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async puntualidadAeropuertos(
    ids: string[],
    mes: string,
  ): Promise<PuntualidadAeropuerto[]> {
    const db = this.prisma.db;
    const tablas = db.sql.public;
    const hasta = ultimoDiaDelMes(mes);
    const plan = tablas.aeropuertos
      .as('aeropuerto')
      .innerJoin(tablas.indicadores_externos.as('indicador'), (f, sql) =>
        sql.eq(f.aeropuerto.icao, f.indicador.entidad),
      )
      .innerJoin(tablas.publicaciones.as('publicacion'), (f, sql) =>
        sql.eq(f.indicador.ejecucion_id, f.publicacion.ejecucion_id),
      )
      .select((f) => ({
        id: f.aeropuerto.id,
        aeropuerto: f.indicador.entidad,
        desde: f.indicador.desde,
        hasta: f.indicador.hasta,
        valores: f.indicador.valores,
      }))
      .where((f, sql) =>
        sql.and(
          sql.in(f.aeropuerto.id, ids),
          sql.eq(f.aeropuerto.archivado_en, null),
          sql.eq(f.indicador.ambito, 'AIRPORT'),
          sql.eq(f.publicacion.servicio_id, SERVICIOS_EUROCONTROL.stakeholder),
          sql.in(f.indicador.granularidad, ['WK', 'DY']),
          sql.gte(f.indicador.desde, mes),
          sql.lte(f.indicador.hasta, hasta),
        ),
      )
      .orderBy('id')
      .orderBy('hasta', { direction: 'desc' })
      .orderBy('desde')
      .build();
    const vistos = new Set<string>();
    const indicadores: PuntualidadAeropuerto[] = [];
    for await (const { id, aeropuerto, desde, hasta, valores } of db.query(
      plan,
    )) {
      if (
        vistos.has(id) ||
        !valores ||
        typeof valores !== 'object' ||
        !('ARR_PUN' in valores)
      )
        continue;
      const puntualidad = valores.ARR_PUN;
      if (typeof puntualidad !== 'number' && typeof puntualidad !== 'string')
        continue;
      vistos.add(id);
      indicadores.push({
        aeropuerto,
        desde,
        hasta,
        puntualidadLlegada: Number(puntualidad) * 100,
      });
      if (vistos.size === ids.length) break;
    }
    return indicadores;
  }

  async actividadMensual(
    origenId: string,
    destinoId: string,
    mes: string,
  ): Promise<ActividadRuta | null> {
    const db = this.prisma.db;
    const tablas = db.sql.public;
    const plan = tablas.publicaciones
      .as('publicacion')
      .innerJoin(tablas.movimientos_aeropuerto.as('movimientos'), (f, sql) =>
        sql.eq(f.movimientos.ejecucion_id, f.publicacion.ejecucion_id),
      )
      .innerJoin(
        tablas.identidades_aeropuerto.as('identidadOrigen'),
        (f, sql) =>
          sql.eq(f.identidadOrigen.identificador, f.movimientos.origen),
      )
      .innerJoin(
        tablas.identidades_aeropuerto.as('identidadDestino'),
        (f, sql) =>
          sql.eq(f.identidadDestino.identificador, f.movimientos.destino),
      )
      .select('despegues', (_f, sql) => sql.count())
      .where((f, sql) =>
        sql.and(
          sql.eq(f.publicacion.servicio_id, SERVICIO_ANAC_ID),
          sql.eq(f.publicacion.periodo, mes.slice(0, 7)),
          sql.eq(f.movimientos.movimiento, 'DESPEGUE'),
          sql.eq(f.identidadOrigen.proveedor, 'ANAC'),
          sql.eq(f.identidadDestino.proveedor, 'ANAC'),
          sql.eq(f.identidadOrigen.aeropuerto_id, origenId),
          sql.eq(f.identidadDestino.aeropuerto_id, destinoId),
        ),
      )
      .build();
    const [resumen] = await db.query(plan);
    return resumen ? { despegues: Number(resumen.despegues) } : null;
  }
}
