import { Injectable } from '@nestjs/common';
import {
  and,
  or,
  type CollectionRowOf,
  type Condition,
  type ModelAccessor,
} from '@prisma/orm-postgres/orm-client';
import type { Contract } from '../../infraestructura/postgres/generated/contract.d.js';
import { PrismaService } from '../../infraestructura/postgres/prisma.service.js';
import {
  conCantidadesRutas,
  consultaCantidadesRutas,
} from '../compartido/cantidades-rutas.js';
import { ofertaVigente } from '../compartido/ofertas-visibles.js';
import { COUNTRY_CONTINENTS } from '../dominio/continentes.js';
import type { ExplorarRutasDto } from './dto/explorar-rutas.dto.js';
import type { RutasGlobalesDto } from './dto/rutas-globales.dto.js';
import {
  paresDentroDeRiesgo,
  parametrosRiesgo,
  type FiltroRiesgo,
} from './riesgo-rutas.repository.js';

/** Ofertas visibles al público: la base común de todas las lecturas de enlaces. */
function ofertasVisibles(prisma: PrismaService) {
  return prisma.models.OfertaRuta.where((r) =>
    and(
      ofertaVigente(r),
      r.ruta.some((conexion) =>
        and(
          conexion.archivadoEn.isNull(),
          conexion.origen.some({ archivadoEn: null }),
          conexion.destino.some({ archivadoEn: null }),
        ),
      ),
    ),
  );
}

function includeRouteDetails(prisma: PrismaService) {
  return ofertasVisibles(prisma)
    .include('ruta', (ruta) =>
      ruta
        .include('origen', (airport) =>
          airport.include('pais', (pais) => pais.select('codigoIso', 'nombre')),
        )
        .include('destino', (airport) =>
          airport.include('pais', (pais) => pais.select('codigoIso', 'nombre')),
        ),
    )
    .include('aerolinea');
}

export type RouteWithRelations = CollectionRowOf<
  ReturnType<typeof includeRouteDetails>
>;

const FILA_CONEXION = {
  id: 'pg/text@1',
  origenId: 'pg/text@1',
  destinoId: 'pg/text@1',
} as const;

/** Códigos ISO (JSON) de los países admitidos en un extremo: todos, salvo en modo continentes. */
function codigosDePaises(dto: RutasGlobalesDto, continente?: string) {
  return JSON.stringify(
    Object.entries(COUNTRY_CONTINENTS)
      .filter(
        ([, continent]) =>
          dto.mode !== 'continents' || continent === continente,
      )
      .map(([iso]) => iso),
  );
}

function parametrosConexiones(dto: RutasGlobalesDto) {
  return {
    originCodes: codigosDePaises(dto, dto.continenteOrigen),
    destinationCodes: codigosDePaises(dto, dto.continenteDestino),
    symmetric: dto.mode === 'global' || dto.mode === 'domestic',
    limit: dto.limit ?? 50,
  };
}

type OfertaFiltrable = ModelAccessor<Contract, 'OfertaRuta'>;

/** Restricciones por extremos: el par exacto (con vuelta opcional) o cualquiera de los lados. */
function condicionesDeExtremos(
  route: OfertaFiltrable,
  dto: ExplorarRutasDto,
  rutas: { id: string }[] | undefined,
): Condition[] {
  const { origenId, destinoId } = dto;
  if (rutas && origenId && destinoId) {
    const ida = route.ruta.some({ origenId, destinoId });
    return [
      route.rutaId.in(rutas.map(({ id }) => id)),
      route.escalas.eq(0),
      dto.incluirRegreso
        ? or(ida, route.ruta.some({ origenId: destinoId, destinoId: origenId }))
        : ida,
    ];
  }
  if (origenId)
    return [
      or(
        route.ruta.some({ origenId }),
        route.ruta.some({ destinoId: origenId }),
      ),
    ];
  return destinoId ? [route.ruta.some({ destinoId })] : [];
}

function condicionesDeExploracion(
  route: OfertaFiltrable,
  dto: ExplorarRutasDto,
  rutas: { id: string }[] | undefined,
): Condition[] {
  const conditions: Condition[] = [];
  if (dto.origen) {
    const iata = dto.origen.trim().toUpperCase();
    conditions.push(
      route.ruta.some((r) =>
        or(r.origen.some({ iata }), r.destino.some({ iata })),
      ),
    );
  }
  conditions.push(...condicionesDeExtremos(route, dto, rutas));
  if (dto.aerolinea)
    conditions.push(
      route.codigoAerolinea.eq(dto.aerolinea.trim().toUpperCase()),
    );
  return conditions;
}

/** Consultas de exploración de rutas: ofertas visibles, conexiones globales y distancias. */
@Injectable()
export class ExploracionRutasRepository {
  constructor(private readonly prisma: PrismaService) {}

  // The global query ranks pairs in PostgreSQL before loading their offers.
  // Keep its visibility predicates aligned with includeRouteDetails; integration tests cover both.
  async seleccionarConexiones(dto: RutasGlobalesDto, riesgo?: FiltroRiesgo) {
    const { prisma } = this;
    const filtro = parametrosRiesgo(riesgo);
    const { originCodes, destinationCodes, symmetric, limit } =
      parametrosConexiones(dto);
    return await prisma.db.query(
      prisma.db.raw.sql`
        WITH cantidades AS MATERIALIZED (${consultaCantidadesRutas(prisma.db)}), riesgo_ok AS (
          SELECT m.origen_id, m.destino_id FROM metricas_ruta m
          WHERE ${filtro.activo} AND m.periodo = ${filtro.fecha}::date AND m.actualizado_en IS NOT NULL AND m.vuelos_totales > 0
          GROUP BY m.origen_id, m.destino_id HAVING SUM(m.vuelos_totales - m.vuelos_cancelados - m.vuelos_sin_evidencia) > 0 AND 100 * SUM(m.vuelos_puntuales) >= (100 - ${filtro.maximo}::int) * SUM(m.vuelos_totales - m.vuelos_cancelados - m.vuelos_sin_evidencia)
        ), candidates AS (
          SELECT
            CASE WHEN ${symmetric} AND (COALESCE(o.iata, o.icao, o.nombre), o.id) > (COALESCE(d.iata, d.icao, d.nombre), d.id) THEN d.id ELSE o.id END AS "origenId",
            CASE WHEN ${symmetric} AND (COALESCE(o.iata, o.icao, o.nombre), o.id) > (COALESCE(d.iata, d.icao, d.nombre), d.id) THEN o.id ELSE d.id END AS "destinoId",
            COALESCE(ocount.cantidad,0) + COALESCE(dcount.cantidad,0) AS score
          FROM rutas conexion
          JOIN aeropuertos o ON o.id = conexion.origen_id
          JOIN aeropuertos d ON d.id = conexion.destino_id
          LEFT JOIN cantidades ocount ON ocount.aeropuerto_id=o.id
          LEFT JOIN cantidades dcount ON dcount.aeropuerto_id=d.id
          LEFT JOIN paises oc ON oc.id = o.pais_id
          LEFT JOIN paises dc ON dc.id = d.pais_id
          WHERE conexion.archivado_en IS NULL AND o.archivado_en IS NULL AND d.archivado_en IS NULL
            AND EXISTS (
              SELECT 1 FROM ofertas_ruta r
              LEFT JOIN aerolineas a ON a.id = r.aerolinea_id
              WHERE r.ruta_id = conexion.id AND r.archivado_en IS NULL AND r.escalas = 0
                AND (r.aerolinea_id IS NULL OR (a.id IS NOT NULL AND a.archivado_en IS NULL))
            ) AND (NOT ${filtro.activo} OR (conexion.origen_id, conexion.destino_id) IN (SELECT origen_id, destino_id FROM riesgo_ok)) AND (
            ${dto.mode === 'global'} OR (
              UPPER(TRIM(oc.codigo_iso)) IN (SELECT jsonb_array_elements_text(${originCodes}::jsonb))
              AND UPPER(TRIM(dc.codigo_iso)) IN (SELECT jsonb_array_elements_text(${destinationCodes}::jsonb))
              AND (
                (${dto.mode === 'domestic'} AND oc.id = ${dto.paisOrigenId ?? ''}::text AND dc.id = oc.id)
                OR (${dto.mode === 'paises'} AND oc.id = ${dto.paisOrigenId ?? ''}::text AND dc.id = ${dto.paisDestinoId ?? ''}::text)
                OR ${dto.mode === 'continents'}
              )
            )
          )
          -- Each pair has at most two directed routes, so this bound preserves the top unique pairs.
          ORDER BY score DESC, "origenId", "destinoId" LIMIT ${symmetric ? 2 * limit : limit}
        ), pairs AS (
          SELECT DISTINCT * FROM candidates ORDER BY score DESC, "origenId", "destinoId" LIMIT ${limit}
        ), directions AS (
          SELECT p.*, p."origenId" AS origin, p."destinoId" AS destination FROM pairs p
          UNION ALL
          SELECT p.*, p."destinoId" AS origin, p."origenId" AS destination FROM pairs p
        )
        SELECT r.id, p."origenId", p."destinoId"
        FROM directions p
        JOIN rutas conexion ON conexion.origen_id = p.origin AND conexion.destino_id = p.destination
          AND (NOT ${filtro.activo} OR (conexion.origen_id, conexion.destino_id) IN (SELECT origen_id, destino_id FROM riesgo_ok))
        JOIN ofertas_ruta r ON r.ruta_id = conexion.id AND r.escalas = 0
        ORDER BY p.score DESC, p."origenId", p."destinoId", r.id
      `
        .returnsRow(FILA_CONEXION)
        .build(),
    );
  }

  /** Ofertas visibles con sus extremos y aerolínea, en el orden en que las devuelva la base. */
  async ofertasConDetalle(ids: string[]) {
    return await includeRouteDetails(this.prisma)
      .where((oferta) => oferta.id.in(ids))
      .all();
  }

  /** Ofertas directas entre dos aeropuertos, con detalle. */
  async ofertasDirectas(origenId: string, destinoId: string) {
    return await includeRouteDetails(this.prisma)
      .where((route) =>
        and(
          route.ruta.some({ origenId }),
          route.ruta.some({ destinoId }),
          route.escalas.eq(0),
        ),
      )
      .all();
  }

  /** Distancia ortodrómica de cada oferta (km), calculada por PostGIS entre los aeropuertos de su ruta. */
  async distanciasKm(ofertaIds: string[]) {
    const { db } = this.prisma;
    const { ofertas_ruta, rutas, aeropuertos } = db.sql.public;
    const ids = JSON.stringify(ofertaIds);
    const distances = await db.query(
      ofertas_ruta
        .as('offer')
        .innerJoin(rutas.as('route'), (f, sql) =>
          sql.eq(f.route.id, f.offer.ruta_id),
        )
        .innerJoin(aeropuertos.as('origin'), (f, sql) =>
          sql.eq(f.origin.id, f.route.origen_id),
        )
        .innerJoin(aeropuertos.as('destination'), (f, sql) =>
          sql.eq(f.destination.id, f.route.destino_id),
        )
        .select((f, sql) => ({
          id: f.offer.id,
          distanciaKm: sql.raw`ST_DistanceSphere(
                  ${f.origin.ubicacion}::geometry,
                  ${f.destination.ubicacion}::geometry
                ) / 1000`.returns('pg/float8@1'),
        }))
        .where((f, sql) =>
          sql.raw`${f.offer.id} IN (SELECT jsonb_array_elements_text(${ids}::jsonb))`.returns(
            'pg/bool@1',
          ),
        )
        .build(),
    );
    return new Map(distances.map((route) => [route.id, route.distanciaKm]));
  }

  /** Rutas entre el origen y el destino pedidos (y la vuelta, si se pide); undefined sin ambos. */
  async rutasDelPar(dto: ExplorarRutasDto) {
    const { origenId, destinoId } = dto;
    if (!origenId || !destinoId) return undefined;
    return await this.prisma.models.Ruta.where((route) => {
      const ida = and(
        route.origenId.eq(origenId),
        route.destinoId.eq(destinoId),
      );
      return dto.incluirRegreso
        ? or(
            ida,
            and(route.origenId.eq(destinoId), route.destinoId.eq(origenId)),
          )
        : ida;
    })
      .select('id')
      .all();
  }

  /** Ofertas visibles que cumplen los filtros de exploración, con el origen de su ruta. */
  async candidatas(
    dto: ExplorarRutasDto,
    rutas: { id: string }[] | undefined,
    riesgo?: FiltroRiesgo,
  ) {
    const candidatas = await ofertasVisibles(this.prisma)
      .where((route) => and(...condicionesDeExploracion(route, dto, rutas)))
      .include('ruta', (ruta) => ruta.select('origenId', 'destinoId'))
      .select('id')
      .all();
    if (!riesgo) return candidatas;
    // Se filtra antes del orden y el límite, para que estos operen sobre rutas con métrica.
    const dentro = await paresDentroDeRiesgo(
      this.prisma,
      candidatas.flatMap(({ ruta }) => (ruta ? [ruta] : [])),
      riesgo,
    );
    return candidatas.filter(
      ({ ruta }) => ruta && dentro.has(`${ruta.origenId}/${ruta.destinoId}`),
    );
  }

  /** Cantidad de rutas vigentes de cada aeropuerto indicado. */
  async cantidadesDeRutas(aeropuertoIds: string[]) {
    const filas = await conCantidadesRutas(
      this.prisma.db,
      aeropuertoIds.map((id) => ({ id })),
    );
    return new Map(filas.map(({ id, cantidadRutas }) => [id, cantidadRutas]));
  }

  /** Hasta dos aeropuertos vigentes con ese IATA/ICAO: más de uno indica un código ambiguo. */
  async aeropuertosVigentesPorCodigo(code: string) {
    return await this.prisma.models.Aeropuerto.where((a) =>
      or(a.iata.eq(code), a.icao.eq(code)),
    )
      .where({ archivadoEn: null })
      .select('id')
      .limit(2)
      .all();
  }
}
