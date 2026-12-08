import { Injectable } from '@nestjs/common';
import { diasDelMes } from '../../dominio/periodos.js';
import {
  LecturaContextoRuta,
  type ActividadRuta,
  type PuntualidadAeropuerto,
} from '../aplicacion/contexto-ruta.js';
import { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';
import { ultimoDiaDelMes } from '../../../infraestructura/postgres/timestamp.js';
import {
  SERVICIO_ANAC_ID,
  SERVICIOS_EUROCONTROL,
} from '../../../ingesta/servicios/servicios.constants.js';

const MAX_OPERADORES = 5;

/** Indicadores semanales y diarios de los aeropuertos, del más reciente al más antiguo. */
function planPuntualidad(db: PrismaService['db'], ids: string[], mes?: string) {
  const tablas = db.sql.public;
  return tablas.aeropuertos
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
      nombre: f.indicador.nombre,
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
        ...(mes
          ? [
              sql.gte(f.indicador.desde, mes),
              sql.lte(f.indicador.hasta, ultimoDiaDelMes(mes)),
            ]
          : []),
      ),
    )
    .orderBy('id')
    .orderBy('hasta', { direction: 'desc' })
    .orderBy('desde')
    .build();
}

/** Valor numérico publicado del indicador, o null si no lo trae. */
function valorDe(valores: unknown, clave: string) {
  if (!valores || typeof valores !== 'object') return null;
  const valor = (valores as Record<string, unknown>)[clave];
  if (typeof valor !== 'number' && typeof valor !== 'string') return null;
  return Number(valor);
}

/** Proporción publicada (0–1) como porcentaje. */
function porcentajeDe(valores: unknown, clave: string) {
  const ratio = valorDe(valores, clave);
  return ratio === null ? null : ratio * 100;
}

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
    mes?: string,
  ): Promise<PuntualidadAeropuerto[]> {
    const db = this.prisma.db;
    const vistos = new Set<string>();
    const indicadores: PuntualidadAeropuerto[] = [];
    for await (const fila of db.query(planPuntualidad(db, ids, mes))) {
      const { id, aeropuerto, nombre, desde, hasta, valores } = fila;
      const puntualidad = porcentajeDe(valores, 'ARR_PUN');
      if (vistos.has(id) || puntualidad === null) continue;
      vistos.add(id);
      indicadores.push({
        aeropuerto,
        desde,
        hasta,
        puntualidadLlegada: puntualidad,
        nombre,
        puntualidadSalida: porcentajeDe(valores, 'DEP_PUN'),
        llegadasPorDia: valorDe(valores, 'AVG_ARR'),
        programacionOperada: porcentajeDe(valores, 'OPE_SCH'),
      });
      if (vistos.size === ids.length) break;
    }
    return indicadores;
  }

  /** El mes pedido si está publicado; si no, el último. */
  private async publicacionAnac(mes?: string) {
    const publicaciones = await this.prisma.db.orm.public.Publicacion.where({
      servicioId: SERVICIO_ANAC_ID,
    })
      .select('ejecucionId', 'periodo')
      .all();
    const ordenadas = publicaciones
      .flatMap(({ ejecucionId, periodo }) =>
        periodo ? [{ ejecucionId, periodo }] : [],
      )
      .sort((a, b) => b.periodo.localeCompare(a.periodo));
    return (
      ordenadas.find((p) => p.periodo === mes?.slice(0, 7)) ?? ordenadas[0]
    );
  }

  async actividadMensual(
    origenId: string,
    destinoId: string,
    mes?: string,
  ): Promise<ActividadRuta | null> {
    const publicacion = await this.publicacionAnac(mes);
    if (!publicacion) return null;
    const db = this.prisma.db;
    const tablas = db.sql.public;
    const plan = tablas.movimientos_aeropuerto
      .as('movimientos')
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
      .select((f) => ({ operador: f.movimientos.operador }))
      .select('despegues', (_f, sql) => sql.count())
      .where((f, sql) =>
        sql.and(
          sql.eq(f.movimientos.ejecucion_id, publicacion.ejecucionId),
          sql.eq(f.movimientos.movimiento, 'DESPEGUE'),
          sql.eq(f.identidadOrigen.proveedor, 'ANAC'),
          sql.eq(f.identidadDestino.proveedor, 'ANAC'),
          sql.eq(f.identidadOrigen.aeropuerto_id, origenId),
          sql.eq(f.identidadDestino.aeropuerto_id, destinoId),
        ),
      )
      .groupBy('operador')
      .build();
    const filas = await db.query(plan);
    const operadores = filas
      .map((f) => ({
        // ANAC publica «0» cuando el movimiento no informa operador.
        nombre: f.operador === '0' ? 'Sin operador informado' : f.operador,
        despegues: Number(f.despegues),
      }))
      .sort(
        (a, b) => b.despegues - a.despegues || a.nombre.localeCompare(b.nombre),
      );
    const despegues = operadores.reduce((total, o) => total + o.despegues, 0);
    if (!despegues) return null;
    const { periodo } = publicacion;
    return {
      periodo,
      despegues,
      promedioDiario: Math.round((despegues / diasDelMes(periodo)) * 10) / 10,
      operadores: operadores.slice(0, MAX_OPERADORES),
    };
  }
}
