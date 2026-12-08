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
import { conCantidadesRutas } from '../compartido/cantidades-rutas.js';
import { ofertaVigente } from '../compartido/ofertas-visibles.js';
import {
  claveDirigida,
  type TramoDirigido,
} from '../dominio/popularidad-rutas.js';
import type { ExplorarRutasDto } from './dto/explorar-rutas.dto.js';
import {
  paresDentroDeRiesgo,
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

  tramosDentroDeRiesgo(tramos: TramoDirigido[], riesgo: FiltroRiesgo) {
    return paresDentroDeRiesgo(this.prisma, tramos, riesgo);
  }

  /** Ofertas directas de esas rutas dirigidas, con la ruta a la que pertenecen. */
  async ofertasDeTramos(tramos: TramoDirigido[]) {
    if (!tramos.length) return [];
    const pedidos = new Set(tramos.map(claveDirigida));
    const rutas = await this.prisma.models.Ruta.where((r) =>
      and(
        r.origenId.in(tramos.map(({ origenId }) => origenId)),
        r.destinoId.in(tramos.map(({ destinoId }) => destinoId)),
      ),
    )
      .select('id', 'origenId', 'destinoId')
      .all();
    const porId = new Map(
      rutas
        .filter((ruta) => pedidos.has(claveDirigida(ruta)))
        .map((ruta) => [ruta.id, claveDirigida(ruta)]),
    );
    if (!porId.size) return [];
    const ofertas = await this.prisma.models.OfertaRuta.where((o) =>
      and(o.rutaId.in([...porId.keys()]), o.escalas.eq(0)),
    )
      .select('id', 'rutaId')
      .orderBy((o) => o.id.asc())
      .all();
    return ofertas.map(({ id, rutaId }) => ({ id, tramo: porId.get(rutaId)! }));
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
