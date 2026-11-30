import { conCantidadesRutas } from '../catalogos/cantidades-rutas.js';
import { extremosDistintos } from '../entities/rutas/domain/ruta.js';
import {
  includeRouteDetails,
  ofertasVisibles,
  seleccionarConexiones,
  type RouteWithRelations,
} from './route-queries.js';
import {
  escribirCatalogo,
  proteccionManual,
} from '../catalogos/catalog-state.js';
import { escaparLike } from '../prisma/escape-like.js';
import type { Transaction } from '../prisma/db.js';
import {
  CrearRutaDto,
  EditarRutaDto,
  CrearOfertaRutaDto,
  EditarOfertaRutaDto,
  ConsultaRutasAdminDto,
} from './dto/administrar-ruta.dto.js';
import { and, or, type Condition } from '@prisma/orm-postgres/orm-client';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { ExploreRoutesDto } from './dto/explore-routes.dto.js';
import { QueryDirectRouteDto } from './dto/query-direct-route.dto.js';
import { GlobalRoutesDto } from './dto/global-routes.dto.js';

export interface GlobalConnection {
  id: string;
  origenId: string;
  destinoId: string;
  ida: DeckGlArcRoute[];
  vuelta: DeckGlArcRoute[];
}

export interface DeckGlArcRoute {
  id: string;
  rutaId: string;
  origen: {
    id: string;
    icao: string | null;
    iata: string | null;
    nombre: string;
    ciudad: string | null;
    pais: string;
    codigoIsoPais: string | null;
    coordenadas: [number, number]; // [longitud, latitud] estándar Deck.gl
  };
  destino: {
    id: string;
    icao: string | null;
    iata: string | null;
    nombre: string;
    ciudad: string | null;
    pais: string;
    codigoIsoPais: string | null;
    coordenadas: [number, number]; // [longitud, latitud] estándar Deck.gl
  };
  aerolinea: {
    iata: string | null;
    nombre: string;
  };
  distanciaKm: number | null;
  distanciaNm: number | null;
  escalas: number;
}

@Injectable()
export class RoutesService {
  constructor(private readonly prisma: PrismaService) {}

  async global(dto: GlobalRoutesDto): Promise<GlobalConnection[]> {
    if (
      (dto.mode === 'paises' && dto.paisOrigenId === dto.paisDestinoId) ||
      (dto.mode === 'continents' &&
        dto.continenteOrigen === dto.continenteDestino)
    ) {
      throw new BadRequestException('Selecciona dos lugares diferentes');
    }
    const selected = await seleccionarConexiones(this.prisma, dto);
    if (!selected.length) return [];
    const rows = await includeRouteDetails(this.prisma)
      .where((route) => route.id.in(selected.map(({ id }) => id)))
      .all();
    const arcs = new Map(
      (await this.withDistances(rows)).map((row) => [
        row.id,
        this.mapToDeckGlArc(row),
      ]),
    );
    const connections = new Map<string, GlobalConnection>();
    for (const row of selected) {
      const arc = arcs.get(row.id);
      if (!arc) continue;
      const id = `${row.origenId}/${row.destinoId}`;
      let conexion = connections.get(id);
      if (!conexion) {
        conexion = {
          id,
          origenId: row.origenId,
          destinoId: row.destinoId,
          ida: [],
          vuelta: [],
        };
        connections.set(id, conexion);
      }
      (arc.origen.id === row.origenId ? conexion.ida : conexion.vuelta).push(
        arc,
      );
    }
    return [...connections.values()];
  }

  async explore(dto: ExploreRoutesDto): Promise<DeckGlArcRoute[]> {
    const { origen, aerolinea, limit = 100 } = dto;
    if (
      dto.origenId &&
      dto.origenId.toLowerCase() === dto.destinoId?.toLowerCase()
    )
      throw new BadRequestException(
        'El origen y el destino deben ser aeropuertos distintos',
      );

    if (dto.incluirRegreso && (!dto.origenId || !dto.destinoId)) {
      throw new BadRequestException('incluirRegreso requiere origen y destino');
    }
    const { origenId, destinoId } = dto;
    const routes =
      origenId && destinoId
        ? await this.prisma.models.Ruta.where((route) => {
            const ida = and(
              route.origenId.eq(origenId),
              route.destinoId.eq(destinoId),
            );
            return dto.incluirRegreso
              ? or(
                  ida,
                  and(
                    route.origenId.eq(destinoId),
                    route.destinoId.eq(origenId),
                  ),
                )
              : ida;
          })
            .select('id')
            .all()
        : undefined;
    if (routes?.length === 0) return [];
    const filtradas = ofertasVisibles(this.prisma).where((route) => {
      const conditions: Condition[] = [];
      if (origen) {
        const iata = origen.trim().toUpperCase();
        conditions.push(
          route.ruta.some((r) =>
            or(r.origen.some({ iata }), r.destino.some({ iata })),
          ),
        );
      }
      if (routes && origenId && destinoId) {
        const ida = route.ruta.some({ origenId, destinoId });
        conditions.push(
          route.rutaId.in(routes.map(({ id }) => id)),
          route.escalas.eq(0),
          dto.incluirRegreso
            ? or(
                ida,
                route.ruta.some({ origenId: destinoId, destinoId: origenId }),
              )
            : ida,
        );
      } else if (origenId) {
        conditions.push(
          or(
            route.ruta.some({ origenId }),
            route.ruta.some({ destinoId: origenId }),
          ),
        );
      } else if (destinoId) {
        conditions.push(route.ruta.some({ destinoId }));
      }
      if (aerolinea)
        conditions.push(
          route.codigoAerolinea.eq(aerolinea.trim().toUpperCase()),
        );
      return and(...conditions);
    });
    // Se ordena por la cantidad de rutas del aeropuerto de origen. Un ORDER BY con ese
    // conteo lo recalcula por fila (18 s con un hub), así que se leen las ofertas
    // candidatas con su origen, se cuentan los orígenes distintos una vez y solo
    // entonces se carga el detalle de las elegidas. Ver docs/redis-bullmq-baseline.md.
    const candidatas = await filtradas
      .include('ruta', (ruta) => ruta.select('origenId'))
      .select('id')
      .all();
    const cantidades = new Map(
      (
        await conCantidadesRutas(
          this.prisma.db,
          [...new Set(candidatas.map(({ ruta }) => ruta?.origenId ?? ''))].map(
            (id) => ({ id }),
          ),
        )
      ).map(({ id, cantidadRutas }) => [id, cantidadRutas]),
    );
    const ordenadas = candidatas
      .map(({ id, ruta }) => ({
        id,
        cantidad: cantidades.get(ruta?.origenId ?? '') ?? 0,
      }))
      .sort((a, b) => b.cantidad - a.cantidad || (a.id < b.id ? -1 : 1))
      .slice(0, dto.incluirRegreso ? undefined : limit)
      .map(({ id }) => id);
    if (!ordenadas.length) return [];
    const posicion = new Map(ordenadas.map((id, indice) => [id, indice]));
    const rows = (
      await includeRouteDetails(this.prisma)
        .where((oferta) => oferta.id.in(ordenadas))
        .all()
    ).sort((a, b) => (posicion.get(a.id) ?? 0) - (posicion.get(b.id) ?? 0));
    const rutas = await this.withDistances(rows);

    return rutas.map((r) => this.mapToDeckGlArc(r));
  }

  async findDirect(dto: QueryDirectRouteDto) {
    const codigoOrigen = dto.origen.trim().toUpperCase();
    const codigoDestino = dto.destino.trim().toUpperCase();
    if (codigoOrigen === codigoDestino)
      throw new BadRequestException(
        'El origen y el destino deben ser aeropuertos distintos',
      );
    const endpoints: string[] = [];
    for (const code of [codigoOrigen, codigoDestino]) {
      const aeropuertos = await this.prisma.models.Aeropuerto.where((a) =>
        or(a.iata.eq(code), a.icao.eq(code)),
      )
        .where({ archivadoEn: null })
        .select('id')
        .limit(2)
        .all();
      if (aeropuertos.length > 1)
        throw new ConflictException('Código de aeropuerto ambiguo');
      if (!aeropuertos.length)
        throw new NotFoundException(
          `Aeropuerto con código ${code} no encontrado`,
        );
      endpoints.push(aeropuertos[0].id);
    }
    const [origenId, destinoId] = endpoints;
    if (!extremosDistintos(origenId, destinoId))
      throw new BadRequestException(
        'El origen y el destino deben ser aeropuertos distintos',
      );

    const rows = await includeRouteDetails(this.prisma)
      .where((route) =>
        and(
          route.ruta.some({ origenId }),
          route.ruta.some({ destinoId }),
          route.escalas.eq(0),
        ),
      )
      .all();
    const rutas = await this.withDistances(rows);

    if (!rutas.length) {
      throw new NotFoundException(
        `No se encontraron vuelos directos entre ${codigoOrigen} y ${codigoDestino}`,
      );
    }

    const first = rutas[0];
    const distanciaKm = first.distanciaKm;

    return {
      origen: {
        iata: first.origen.iata,
        nombre: first.origen.nombre,
        ciudad: first.origen.ciudad,
        pais: first.origen.nombrePais,
        codigoIsoPais: first.origen.pais?.codigoIso ?? null,
        coordenadas: [first.origen.longitud, first.origen.latitud],
      },
      destino: {
        iata: first.destino.iata,
        nombre: first.destino.nombre,
        ciudad: first.destino.ciudad,
        pais: first.destino.nombrePais,
        codigoIsoPais: first.destino.pais?.codigoIso ?? null,
        coordenadas: [first.destino.longitud, first.destino.latitud],
      },
      distanciaKm: Math.round(distanciaKm * 10) / 10,
      distanciaNm: Math.round((distanciaKm / 1.852) * 10) / 10,
      cantidadOperadores: rutas.length,
      operadores: rutas.map((r) => ({
        nombreAerolinea:
          r.aerolinea?.nombre ?? r.codigoAerolinea ?? 'Desconocida',
        iataAerolinea: r.aerolinea?.iata ?? r.codigoAerolinea,
        escalas: r.escalas,
      })),
    };
  }

  private async withDistances(ofertas: RouteWithRelations[]) {
    const rows = ofertas.map((oferta) => {
      if (!oferta.ruta || !oferta.ruta.origen || !oferta.ruta.destino)
        throw new NotFoundException('La ruta ya no está disponible');
      return {
        ...oferta,
        origenId: oferta.ruta.origenId,
        destinoId: oferta.ruta.destinoId,
        origen: oferta.ruta.origen,
        destino: oferta.ruta.destino,
      };
    });
    if (!rows.length) return [];
    const { db } = this.prisma;
    const { ofertas_ruta, rutas, aeropuertos } = db.sql.public;
    const ids = JSON.stringify(rows.map(({ id }) => id));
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
    const byId = new Map(
      distances.map((route) => [route.id, route.distanciaKm]),
    );
    return rows.map((route) => {
      const distanciaKm = byId.get(route.id);
      if (distanciaKm === undefined)
        throw new NotFoundException('La ruta ya no está disponible');
      return { ...route, distanciaKm };
    });
  }

  private mapToDeckGlArc(
    route: Awaited<ReturnType<RoutesService['withDistances']>>[number],
  ): DeckGlArcRoute {
    const distanciaKm = route.distanciaKm;

    return {
      id: route.id,
      rutaId: route.rutaId,
      origen: {
        id: route.origen.id,
        icao: route.origen.icao,
        iata: route.origen.iata,
        nombre: route.origen.nombre,
        ciudad: route.origen.ciudad,
        pais: route.origen.nombrePais,
        codigoIsoPais: route.origen.pais?.codigoIso ?? null,
        coordenadas: [route.origen.longitud, route.origen.latitud],
      },
      destino: {
        id: route.destino.id,
        icao: route.destino.icao,
        iata: route.destino.iata,
        nombre: route.destino.nombre,
        ciudad: route.destino.ciudad,
        pais: route.destino.nombrePais,
        codigoIsoPais: route.destino.pais?.codigoIso ?? null,
        coordenadas: [route.destino.longitud, route.destino.latitud],
      },
      aerolinea: {
        iata: route.aerolinea?.iata ?? route.codigoAerolinea,
        nombre:
          route.aerolinea?.nombre ?? route.codigoAerolinea ?? 'Desconocida',
      },
      distanciaKm: Math.round(distanciaKm * 10) / 10,
      distanciaNm: Math.round((distanciaKm / 1.852) * 10) / 10,
      escalas: route.escalas,
    };
  }

  async listarAdmin(consulta: ConsultaRutasAdminDto) {
    let query = this.prisma.models.Ruta.include('origen')
      .include('destino')
      .include('ofertas', (ofertas) => ofertas.include('aerolinea'));
    if (consulta.estado === 'vigentes')
      query = query.where({ archivadoEn: null });
    if (consulta.estado === 'archivados')
      query = query.where((r) => r.archivadoEn.isNotNull());
    if (consulta.ofertas === 'sin')
      query = query.where((r) => r.ofertas.none());
    if (consulta.ofertas === 'con')
      query = query.where((r) => r.ofertas.some());
    const patron = consulta.busqueda
      ? `%${escaparLike(consulta.busqueda)}%`
      : null;
    if (patron) {
      query = query.where((r) =>
        or(
          r.id.ilike(patron),
          r.origen.some((a) =>
            or(a.nombre.ilike(patron), a.iata.ilike(patron)),
          ),
          r.destino.some((a) =>
            or(a.nombre.ilike(patron), a.iata.ilike(patron)),
          ),
        ),
      );
    }
    const [datos, resumen] = await Promise.all([
      query
        .orderBy((r) => r.id.asc())
        .offset((consulta.pagina - 1) * consulta.limite)
        .limit(consulta.limite)
        .all(),
      query.aggregate((r) => ({ total: r.count() })),
    ]);
    return {
      datos,
      total: Number(resumen.total),
      pagina: consulta.pagina,
      limite: consulta.limite,
    };
  }

  async detalleAdmin(id: string) {
    const registro = await this.prisma.models.Ruta.include('origen')
      .include('destino')
      .include('ofertas', (ofertas) => ofertas.include('aerolinea'))
      .first({ id });
    if (!registro) throw new NotFoundException('La ruta no existe');
    return registro;
  }

  private async validarReferencias(
    tx: Transaction,
    origenId: string,
    destinoId: string,
    aerolineaId?: string | null,
  ) {
    if (!extremosDistintos(origenId, destinoId))
      throw new BadRequestException(
        'El origen y el destino deben ser distintos',
      );
    const aeropuertos = await tx.orm.public.Aeropuerto.where((a) =>
      or(a.id.eq(origenId), a.id.eq(destinoId)),
    )
      .where({ archivadoEn: null })
      .all();
    if (aeropuertos.length !== 2)
      throw new NotFoundException(
        'Los aeropuertos deben existir y estar sin archivar',
      );
    if (
      aerolineaId &&
      !(await tx.orm.public.Aerolinea.first({
        id: aerolineaId,
        archivadoEn: null,
      }))
    )
      throw new NotFoundException(
        'La aerolínea debe existir y estar sin archivar',
      );
  }

  crearAdmin(datos: CrearRutaDto) {
    return escribirCatalogo(this.prisma.db, async (tx) => {
      await this.validarReferencias(tx, datos.origenId, datos.destinoId);
      const registro = await tx.orm.public.Ruta.create({
        ...datos,
        protegidoManualmente: true,
      });
      return registro;
    });
  }

  editarAdmin(id: string, datos: EditarRutaDto) {
    return escribirCatalogo(this.prisma.db, async (tx) => {
      const actual = await tx.orm.public.Ruta.first({ id });
      if (!actual) throw new NotFoundException('La ruta no existe');
      if (actual.archivadoEn)
        throw new ConflictException('La ruta está archivada');
      const cambiaExtremos =
        (datos.origenId !== undefined && datos.origenId !== actual.origenId) ||
        (datos.destinoId !== undefined && datos.destinoId !== actual.destinoId);
      if (
        cambiaExtremos &&
        (await tx.orm.public.OfertaRuta.first({ rutaId: id }))
      ) {
        throw new ConflictException(
          'Los aeropuertos de una ruta con ofertas no pueden modificarse',
        );
      }
      const { protegidoManualmente, ...cambios } = datos;
      const referencia = { ...actual, ...cambios };
      if (Object.keys(cambios).length)
        await this.validarReferencias(
          tx,
          referencia.origenId,
          referencia.destinoId,
        );
      const registro = await tx.orm.public.Ruta.where({ id }).update({
        ...cambios,
        protegidoManualmente: proteccionManual(
          cambios,
          protegidoManualmente,
          actual.protegidoManualmente,
        ),
      });
      return registro;
    });
  }

  async archivarAdmin(id: string) {
    await escribirCatalogo(this.prisma.db, async (tx) => {
      const actual = await tx.orm.public.Ruta.first({ id });
      if (!actual) throw new NotFoundException('La ruta no existe');
      if (actual.archivadoEn) return;
      await tx.orm.public.Ruta.where({ id }).update({
        archivadoEn: new Date()
          .toISOString()
          .replace('T', ' ')
          .replace('Z', ''),
      });
    });
  }

  private async rutaVigente(tx: Transaction, rutaId: string) {
    const ruta = await tx.orm.public.Ruta.first({ id: rutaId });
    if (!ruta) throw new NotFoundException('La ruta no existe');
    if (ruta.archivadoEn) throw new ConflictException('La ruta está archivada');
    await this.validarReferencias(tx, ruta.origenId, ruta.destinoId);
    return ruta;
  }

  crearOferta(rutaId: string, datos: CrearOfertaRutaDto) {
    return escribirCatalogo(this.prisma.db, async (tx) => {
      await this.rutaVigente(tx, rutaId);
      if (
        datos.aerolineaId &&
        !(await tx.orm.public.Aerolinea.first({
          id: datos.aerolineaId,
          archivadoEn: null,
        }))
      )
        throw new NotFoundException(
          'La aerolínea debe existir y estar sin archivar',
        );
      const oferta = await tx.orm.public.OfertaRuta.create({
        ...datos,
        rutaId,
        fuente: 'Administrativa',
        protegidoManualmente: true,
      });
      return oferta;
    });
  }

  editarOferta(rutaId: string, id: string, datos: EditarOfertaRutaDto) {
    return escribirCatalogo(this.prisma.db, async (tx) => {
      await this.rutaVigente(tx, rutaId);
      const actual = await tx.orm.public.OfertaRuta.first({ id, rutaId });
      if (!actual)
        throw new NotFoundException('La oferta no existe en esta ruta');
      if (actual.archivadoEn)
        throw new ConflictException('La oferta está archivada');
      if (
        datos.aerolineaId &&
        !(await tx.orm.public.Aerolinea.first({
          id: datos.aerolineaId,
          archivadoEn: null,
        }))
      )
        throw new NotFoundException(
          'La aerolínea debe existir y estar sin archivar',
        );
      const { protegidoManualmente, ...cambios } = datos;
      const oferta = await tx.orm.public.OfertaRuta.where({
        id,
        rutaId,
      }).update({
        ...cambios,
        protegidoManualmente: proteccionManual(
          cambios,
          protegidoManualmente,
          actual.protegidoManualmente,
        ),
      });
      return oferta;
    });
  }

  async archivarOferta(rutaId: string, id: string) {
    await escribirCatalogo(this.prisma.db, async (tx) => {
      const actual = await tx.orm.public.OfertaRuta.first({ id, rutaId });
      if (!actual)
        throw new NotFoundException('La oferta no existe en esta ruta');
      if (!actual.archivadoEn)
        await tx.orm.public.OfertaRuta.where({ id, rutaId }).update({
          archivadoEn: new Date()
            .toISOString()
            .replace('T', ' ')
            .replace('Z', ''),
        });
    });
  }
}
