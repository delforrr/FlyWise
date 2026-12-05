import { ahoraUtc } from '../infrastructure/postgres/timestamp.js';
import {
  cantidadesRutas,
  conCantidadesRutas,
  consultaCantidadesRutas,
  sumarCantidadesRutas,
} from '../catalogos/cantidades-rutas.js';
import { ubicacionAeropuerto } from './ubicacion.js';
import { escaparLike } from '../infrastructure/postgres/escape-like.js';
import { ConsultaCatalogoDto } from '../common/dto/consulta-catalogo.dto.js';
import {
  escribirCatalogo,
  proteccionManual,
} from '../catalogos/catalog-state.js';
import {
  CrearAeropuertoDto,
  EditarAeropuertoDto,
} from './dto/administrar-aeropuerto.dto.js';
import { and, or } from '@prisma/orm-postgres/orm-client';
import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../infrastructure/postgres/prisma.service.js';
import { CatalogAirportsDto } from './dto/catalog-airports.dto.js';
import { SearchAirportsDto } from './dto/search-airports.dto.js';
import { NearbyAirportsDto } from './dto/nearby-airports.dto.js';

/** Aplana el país normalizado en los campos `nombrePais` y `codigoIsoPais` de la API. */
function withCountryCode<
  T extends { pais?: { codigoIso: string | null; nombre: string } | null },
>(row: T) {
  const { pais, ...airport } = row;
  return {
    ...airport,
    nombrePais: pais?.nombre ?? null,
    codigoIsoPais: pais?.codigoIso ?? null,
  };
}

/** Más rutas primero; a igual cantidad, por nombre e identificador. */
function ordenarPorRutas<
  T extends {
    id: string;
    nombre: string;
    rutasOrigen: number;
    rutasDestino: number;
  },
>(filas: T[]) {
  return filas
    .map(sumarCantidadesRutas)
    .sort(
      (a, b) =>
        b.cantidadRutas - a.cantidadRutas ||
        a.nombre.localeCompare(b.nombre) ||
        a.id.localeCompare(b.id),
    );
}

export interface NearbyAirportResult {
  id: string;
  nombre: string;
  ciudad: string | null;
  nombrePais: string;
  codigoIsoPais: string | null;
  iata: string | null;
  icao: string | null;
  latitud: number;
  longitud: number;
  cantidadRutas: number;
  distanciaKm: number;
}

@Injectable()
export class AirportsService {
  constructor(private readonly prisma: PrismaService) {}

  async catalog(dto: CatalogAirportsDto) {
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

  async search(searchDto: SearchAirportsDto) {
    const term = searchDto.q.trim();
    const limit = searchDto.limit ?? 20;
    const upperTerm = term.toUpperCase();
    const code = /^[A-Z0-9]{3,4}$/.test(upperTerm) ? upperTerm : null;
    const matches = await this.findMatches(term, limit, code);
    return conCantidadesRutas(this.prisma.db, matches);
  }

  /**
   * Primero los códigos exactos y luego los nombres; en cada grupo, el aeropuerto con
   * más rutas. Ordenar con ese conteo en SQL lo recalcula por fila candidata, así que
   * se cuenta en la misma consulta que filtra y se ordena aquí; solo los elegidos
   * cargan su detalle.
   */
  private async findMatches(term: string, limit: number, code: string | null) {
    const { db } = this.prisma;
    const active = this.prisma.models.Aeropuerto.where({ archivadoEn: null });
    const exact = code
      ? ordenarPorRutas(
          await active
            .where((airport) =>
              or(airport.iata.eq(code), airport.icao.eq(code)),
            )
            .with(cantidadesRutas(db))
            .select('id', 'nombre')
            .all(),
        ).slice(0, limit)
      : [];
    let elegidos = exact;
    if (exact.length < limit) {
      const pattern = `%${escaparLike(term)}%`;
      const byName = ordenarPorRutas(
        await active
          .where((airport) =>
            or(airport.nombre.ilike(pattern), airport.ciudad.ilike(pattern)),
          )
          .with(cantidadesRutas(db))
          .select('id', 'nombre')
          .all(),
      );
      const exactIds = new Set(exact.map(({ id }) => id));
      elegidos = [
        ...exact,
        ...byName.filter(({ id }) => !exactIds.has(id)),
      ].slice(0, limit);
    }
    if (!elegidos.length) return [];
    const posicion = new Map(elegidos.map(({ id }, indice) => [id, indice]));
    const filas = await active
      .where((airport) => airport.id.in(elegidos.map(({ id }) => id)))
      .include('pais', (pais) => pais.select('codigoIso', 'nombre'))
      .all();
    return filas
      .sort((a, b) => (posicion.get(a.id) ?? 0) - (posicion.get(b.id) ?? 0))
      .map(withCountryCode);
  }

  async findNearby(
    nearbyDto: NearbyAirportsDto,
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

  async findByCode(code: string) {
    const upperCode = code.trim().toUpperCase();

    const aeropuertos = await this.prisma.models.Aeropuerto.where((airport) =>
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
              r.ofertas.some((f) =>
                and(
                  f.archivadoEn.isNull(),
                  or(
                    f.aerolineaId.isNull(),
                    f.aerolinea.some({ archivadoEn: null }),
                  ),
                ),
              ),
            ),
          )
          .limit(10)
          .include('destino')
          .include('ofertas', (ofertas) =>
            ofertas
              .where((f) =>
                and(
                  f.archivadoEn.isNull(),
                  or(
                    f.aerolineaId.isNull(),
                    f.aerolinea.some({ archivadoEn: null }),
                  ),
                ),
              )
              .include('aerolinea'),
          ),
      )
      .limit(2)
      .all();
    if (aeropuertos.length > 1)
      throw new ConflictException(
        'Código ambiguo; seleccione la entidad por su identidad interna',
      );
    const [airport] = aeropuertos;

    if (!airport) {
      throw new NotFoundException(
        `Aeropuerto con código ${upperCode} no encontrado`,
      );
    }

    const [origen, ...destinos] = await conCantidadesRutas(this.prisma.db, [
      withCountryCode(airport),
      ...airport.rutasOrigen.map((ruta) => ruta.destino),
    ]);
    return {
      ...origen,
      rutasOrigen: airport.rutasOrigen.map((ruta, i) => ({
        ...ruta,
        destino: destinos[i],
      })),
    };
  }

  async listarAdmin(consulta: ConsultaCatalogoDto) {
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
        .offset((consulta.pagina - 1) * consulta.limite)
        .limit(consulta.limite)
        .all(),
      query.aggregate((a) => ({ total: a.count() })),
    ]);
    return {
      datos: datos.map((fila) => withCountryCode(sumarCantidadesRutas(fila))),
      total: Number(resumen.total),
      pagina: consulta.pagina,
      limite: consulta.limite,
    };
  }

  async detalleAdmin(id: string) {
    const registro = await this.prisma.models.Aeropuerto.with(
      cantidadesRutas(this.prisma.db),
    )
      .include('pais', (pais) => pais.select('codigoIso', 'nombre'))
      .first({ id });
    if (!registro) throw new NotFoundException('El aeropuerto no existe');
    return withCountryCode(sumarCantidadesRutas(registro));
  }

  crearAdmin(datos: CrearAeropuertoDto) {
    return escribirCatalogo(this.prisma.db, async (tx) => {
      const pais = await tx.orm.public.Pais.first({ id: datos.paisId });
      if (!pais) throw new NotFoundException('El país no existe');
      const creado = await tx.orm.public.Aeropuerto.create({
        ...datos,
        ubicacion: ubicacionAeropuerto(datos.latitud, datos.longitud),
        protegidoManualmente: true,
      });
      return withCountryCode({ ...creado, pais });
    });
  }

  editarAdmin(id: string, datos: EditarAeropuertoDto) {
    return escribirCatalogo(this.prisma.db, async (tx) => {
      const actual = await tx.orm.public.Aeropuerto.first({ id });
      if (!actual) throw new NotFoundException('El aeropuerto no existe');
      if (actual.archivadoEn)
        throw new ConflictException('El aeropuerto está archivado');
      const { protegidoManualmente, ...cambios } = datos;
      const pais = datos.paisId
        ? await tx.orm.public.Pais.first({ id: datos.paisId })
        : undefined;
      if (datos.paisId && !pais)
        throw new NotFoundException('El país no existe');
      const editado = await tx.orm.public.Aeropuerto.where({ id }).update({
        ...cambios,
        ubicacion: ubicacionAeropuerto(
          datos.latitud ?? actual.latitud,
          datos.longitud ?? actual.longitud,
        ),
        protegidoManualmente: proteccionManual(
          cambios,
          protegidoManualmente,
          actual.protegidoManualmente,
        ),
      });
      return (
        editado &&
        withCountryCode({
          ...editado,
          pais: pais ?? (await tx.orm.public.Pais.first({ id: actual.paisId })),
        })
      );
    });
  }

  async archivarAdmin(id: string) {
    await escribirCatalogo(this.prisma.db, async (tx) => {
      const actual = await tx.orm.public.Aeropuerto.first({ id });
      if (!actual) throw new NotFoundException('El aeropuerto no existe');
      if (actual.archivadoEn) return;
      await tx.orm.public.Aeropuerto.where({ id }).update({
        archivadoEn: ahoraUtc(),
      });
    });
  }
}
