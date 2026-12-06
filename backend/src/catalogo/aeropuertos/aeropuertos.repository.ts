import { Injectable } from '@nestjs/common';
import { and, or } from '@prisma/orm-postgres/orm-client';
import type { ConsultaCatalogoDto } from '../../common/dto/consulta-catalogo.dto.js';
import { desplazamiento } from '../../common/utilidades/paginacion.js';
import { escaparLike } from '../../infraestructura/postgres/escape-like.js';
import { PrismaService } from '../../infraestructura/postgres/prisma.service.js';
import {
  cantidadesRutas,
  conCantidadesRutas,
  consultaCantidadesRutas,
} from '../compartido/cantidades-rutas.js';
import { ofertaVigente } from '../compartido/ofertas-visibles.js';
import type { NearbyAirportResult } from './aeropuerto-api.js';
import type { AeropuertosCercanosDto } from './dto/aeropuertos-cercanos.dto.js';
import type { CatalogoAeropuertosDto } from './dto/catalogo-aeropuertos.dto.js';

/** Consultas del catálogo de aeropuertos; las escrituras viven en AeropuertosEscrituraRepository. */
@Injectable()
export class AeropuertosRepository {
  constructor(private readonly prisma: PrismaService) {}

  async catalogo(dto: CatalogoAeropuertosDto) {
    const { db } = this.prisma;
    return db.query(
      db.raw.sql`
        WITH cantidades AS MATERIALIZED (${consultaCantidadesRutas(db)})
        SELECT a.id,a.nombre,a.ciudad,p.nombre AS "nombrePais",a.iata,a.icao,
          a.latitud,a.longitud,a.pais_id AS "paisId",
          a.protegido_manualmente AS "protegidoManualmente",
          a.archivado_en::text AS "archivadoEn",p.codigo_iso AS "codigoIsoPais",
          COALESCE(c.cantidad,0) AS "cantidadRutas"
        FROM aeropuertos a
        JOIN paises p ON p.id=a.pais_id
        LEFT JOIN cantidades c ON c.aeropuerto_id=a.id
        WHERE a.archivado_en IS NULL
        ORDER BY "cantidadRutas" DESC,a.id ASC
        LIMIT ${dto.limit} OFFSET ${dto.offset}
      `
        .returnsRow({
          id: 'pg/text@1',
          nombre: 'pg/text@1',
          ciudad: { codecId: 'pg/text@1', nullable: true },
          nombrePais: 'pg/text@1',
          iata: { codecId: 'pg/text@1', nullable: true },
          icao: { codecId: 'pg/text@1', nullable: true },
          latitud: 'pg/float8@1',
          longitud: 'pg/float8@1',
          codigoIsoPais: { codecId: 'pg/text@1', nullable: true },
          paisId: 'pg/text@1',
          archivadoEn: { codecId: 'pg/text@1', nullable: true },
          protegidoManualmente: 'pg/bool@1',
          cantidadRutas: 'pg/int4@1',
        })
        .build(),
    );
  }

  /** Agrega `cantidadRutas` (rutas vigentes de origen y destino) a filas con `id`. */
  conCantidades<T extends { id: string }>(filas: T[]) {
    return conCantidadesRutas(this.prisma.db, filas);
  }

  /** Aeropuertos vigentes con ese IATA o ICAO, con sus cantidades; ordenar y elegir es del service. */
  async candidatasPorCodigo(codigo: string) {
    return await this.prisma.models.Aeropuerto.where({ archivadoEn: null })
      .where((airport) => or(airport.iata.eq(codigo), airport.icao.eq(codigo)))
      .with(cantidadesRutas(this.prisma.db))
      .select('id', 'nombre')
      .all();
  }

  /** Aeropuertos vigentes cuyo nombre o ciudad contiene el término, con sus cantidades. */
  async candidatasPorNombre(term: string) {
    const pattern = `%${escaparLike(term)}%`;
    return await this.prisma.models.Aeropuerto.where({ archivadoEn: null })
      .where((airport) =>
        or(airport.nombre.ilike(pattern), airport.ciudad.ilike(pattern)),
      )
      .with(cantidadesRutas(this.prisma.db))
      .select('id', 'nombre')
      .all();
  }

  /** Detalle de los aeropuertos elegidos, sin orden garantizado. */
  async detalleDe(ids: string[]) {
    return await this.prisma.models.Aeropuerto.where({ archivadoEn: null })
      .where((airport) => airport.id.in(ids))
      .include('pais', (pais) => pais.select('codigoIso', 'nombre'))
      .all();
  }

  async cercanos(
    nearbyDto: AeropuertosCercanosDto,
  ): Promise<NearbyAirportResult[]> {
    const { db } = this.prisma;
    const { aeropuertos, paises } = db.sql.public;
    const { lat, lng, radiusKm } = nearbyDto;
    const cercanos = await db.query(
      aeropuertos
        .as('airport')
        .innerJoin(paises.as('country'), (f, sql) =>
          sql.eq(f.airport.pais_id, f.country.id),
        )
        .select(({ airport, country }) => ({
          id: airport.id,
          nombre: airport.nombre,
          ciudad: airport.ciudad,
          nombrePais: country.nombre,
          codigoIsoPais: country.codigo_iso,
          iata: airport.iata,
          icao: airport.icao,
          latitud: airport.latitud,
          longitud: airport.longitud,
        }))
        .where(({ airport }, sql) => sql.eq(airport.archivado_en, null))
        .select('distanciaKm', ({ airport }, sql) =>
          sql.raw`ROUND((ST_DistanceSphere(
            ${airport.ubicacion}::geometry,
            ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)
          ) / 1000)::numeric, 1)::float8`.returns('pg/float8@1'),
        )
        .where(({ airport }, sql) =>
          sql.raw`ST_DWithin(
            ${airport.ubicacion},
            ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography,
            ${radiusKm * 1000}
          )`.returns('pg/bool@1'),
        )
        .orderBy('distanciaKm')
        .limit(50)
        .build(),
    );
    // Solo se muestra: se cuenta para las ≤50 filas elegidas, no por cada candidata.
    return conCantidadesRutas(db, cercanos);
  }

  /** Hasta dos coincidencias por código: más de una indica un código ambiguo. */
  async buscarVigentesPorCodigo(upperCode: string) {
    return await this.prisma.models.Aeropuerto.where((airport) =>
      or(airport.iata.eq(upperCode), airport.icao.eq(upperCode)),
    )
      .where({ archivadoEn: null })
      .include('pais', (pais) => pais.select('codigoIso', 'nombre'))
      .include('rutasOrigen', (rutas) =>
        rutas
          .where((r) =>
            and(
              r.archivadoEn.isNull(),
              r.destino.some({ archivadoEn: null }),
              r.ofertas.some(ofertaVigente),
            ),
          )
          .limit(10)
          .include('destino')
          .include('ofertas', (ofertas) =>
            ofertas.where(ofertaVigente).include('aerolinea'),
          ),
      )
      .limit(2)
      .all();
  }

  async listarConCantidades(consulta: ConsultaCatalogoDto) {
    let query = this.prisma.models.Aeropuerto;
    if (consulta.estado === 'vigentes')
      query = query.where({ archivadoEn: null });
    if (consulta.estado === 'archivados')
      query = query.where((a) => a.archivadoEn.isNotNull());
    if (consulta.busqueda) {
      const patron = `%${escaparLike(consulta.busqueda)}%`;
      query = query.where((a) =>
        or(
          a.nombre.ilike(patron),
          a.iata.ilike(patron),
          a.icao.ilike(patron),
          a.ciudad.ilike(patron),
        ),
      );
    }
    const [datos, resumen] = await Promise.all([
      query
        .with(cantidadesRutas(this.prisma.db))
        .include('pais', (pais) => pais.select('codigoIso', 'nombre'))
        .orderBy([(a) => a.nombre.asc(), (a) => a.id.asc()])
        .offset(desplazamiento(consulta))
        .limit(consulta.limite)
        .all(),
      query.aggregate((a) => ({ total: a.count() })),
    ]);
    return { datos, total: Number(resumen.total) };
  }

  buscarConCantidades(id: string) {
    return this.prisma.models.Aeropuerto.with(cantidadesRutas(this.prisma.db))
      .include('pais', (pais) => pais.select('codigoIso', 'nombre'))
      .first({ id });
  }
}
