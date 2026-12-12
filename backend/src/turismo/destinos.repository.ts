import { Injectable } from '@nestjs/common';
import { consultaCantidadesRutas } from '../catalogo/compartido/cantidades-rutas.js';
import { escaparLike } from '../infraestructura/postgres/escape-like.js';
import { PrismaService } from '../infraestructura/postgres/prisma.service.js';
import type {
  AeropuertoCiudad,
  CiudadDestino,
  LlegadaDirecta,
} from './dominio/destino.js';

/**
 * Una ciudad es un grupo de aeropuertos vigentes con IATA del mismo país y el mismo nombre
 * de ciudad, sin tildes, mayúsculas ni aclaraciones entre paréntesis: «Buenos Aires
 * (Ezeiza)» y «Buenos Aires» son la misma. Sin ciudad cargada, el aeropuerto es su propia
 * ciudad. Todas las consultas repiten la misma expresión (no hay tabla de ciudades).
 */
const FILA_CIUDAD = {
  iata: 'pg/text@1',
  ciudad: 'pg/text@1',
  pais: 'pg/text@1',
  codigoIsoPais: { codecId: 'pg/text@1', nullable: true },
  aeropuertos: 'pg/jsonb@1',
  cantidadRutas: 'pg/int4@1',
} as const;

const FILA_AEROPUERTO = {
  coincidencias: 'pg/int4@1',
  id: 'pg/text@1',
  iata: 'pg/text@1',
  nombre: 'pg/text@1',
  ciudad: 'pg/text@1',
  latitud: 'pg/float8@1',
  longitud: 'pg/float8@1',
  pais: 'pg/text@1',
  codigoIsoPais: { codecId: 'pg/text@1', nullable: true },
  pedido: 'pg/bool@1',
} as const;

const FILA_LLEGADA = {
  origenId: 'pg/text@1',
  origenIata: { codecId: 'pg/text@1', nullable: true },
  origenNombre: 'pg/text@1',
  origenCiudad: { codecId: 'pg/text@1', nullable: true },
  origenPais: 'pg/text@1',
  destinoId: 'pg/text@1',
  destinoIata: 'pg/text@1',
  aerolineas: 'pg/int4@1',
} as const;

export interface FiltroCiudades {
  /** Texto ya recortado; vacío lista todas por conectividad (destacadas). */
  texto: string;
  limite: number;
}

@Injectable()
export class DestinosRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Ciudades por nombre o IATA (el IATA exacto primero), o las más conectadas sin texto. */
  async ciudades({ texto, limite }: FiltroCiudades): Promise<CiudadDestino[]> {
    const { db } = this.prisma;
    const patron = `%${escaparLike(texto.toLowerCase())}%`;
    const filas = await db.query(
      db.raw.sql`
        WITH cantidades AS MATERIALIZED (${consultaCantidadesRutas(db)}),
        aeropuertos_ciudad AS (
          SELECT a.iata, a.nombre, a.pais_id, c.cantidad,
            COALESCE(NULLIF(btrim(regexp_replace(a.ciudad, '[[:space:]]*[(].*[)][[:space:]]*$', '')), ''), a.nombre) AS ciudad,
            CASE WHEN NULLIF(btrim(a.ciudad), '') IS NULL THEN a.id ELSE
              translate(lower(btrim(regexp_replace(a.ciudad, '[[:space:]]*[(].*[)][[:space:]]*$', ''))),
                'áàâäãåéèêëíìîïóòôöõúùûüñç', 'aaaaaaeeeeiiiiooooouuuunc') END AS clave
          FROM aeropuertos a
          JOIN cantidades c ON c.aeropuerto_id = a.id AND c.cantidad > 0
          WHERE a.archivado_en IS NULL AND a.iata IS NOT NULL
        ),
        ciudades AS (
          SELECT pais_id, clave,
            (array_agg(iata ORDER BY cantidad DESC, iata))[1] AS iata,
            (array_agg(ciudad ORDER BY cantidad DESC, iata))[1] AS ciudad,
            jsonb_agg(jsonb_build_object('iata', iata, 'nombre', nombre) ORDER BY cantidad DESC, iata) AS aeropuertos,
            SUM(cantidad)::int4 AS "cantidadRutas",
            bool_or(iata = upper(${texto})) AS exacto,
            bool_or(translate(lower(ciudad), 'áàâäãåéèêëíìîïóòôöõúùûüñç', 'aaaaaaeeeeiiiiooooouuuunc')
              LIKE translate(${patron}, 'áàâäãåéèêëíìîïóòôöõúùûüñç', 'aaaaaaeeeeiiiiooooouuuunc')) AS nombrado
          FROM aeropuertos_ciudad
          GROUP BY pais_id, clave
        )
        SELECT c.iata, c.ciudad, p.nombre AS pais, p.codigo_iso AS "codigoIsoPais",
          c.aeropuertos, c."cantidadRutas"
        FROM ciudades c
        JOIN paises p ON p.id = c.pais_id
        WHERE ${texto} = '' OR c.exacto OR c.nombrado
        ORDER BY c.exacto DESC, c."cantidadRutas" DESC, c.ciudad
        LIMIT ${limite}
      `
        .returnsRow(FILA_CIUDAD)
        .build(),
    );
    return filas.map(({ aeropuertos, ...ciudad }) => ({
      ...ciudad,
      aeropuertos: aeropuertos as CiudadDestino['aeropuertos'],
    }));
  }

  /**
   * Aeropuertos de la ciudad del IATA pedido: él mismo y los otros de su ciudad con alguna
   * ruta vigente. `coincidencias` > 1 indica un IATA ambiguo (lo decide el service).
   */
  async aeropuertosDeCiudad(iata: string): Promise<AeropuertoCiudad[]> {
    const { db } = this.prisma;
    return db.query(
      db.raw.sql`
        WITH aeropuertos_ciudad AS (
          SELECT a.*, p.nombre AS pais, p.codigo_iso,
            COALESCE(NULLIF(btrim(regexp_replace(a.ciudad, '[[:space:]]*[(].*[)][[:space:]]*$', '')), ''), a.nombre) AS ciudad_visible,
            CASE WHEN NULLIF(btrim(a.ciudad), '') IS NULL THEN a.id ELSE
              translate(lower(btrim(regexp_replace(a.ciudad, '[[:space:]]*[(].*[)][[:space:]]*$', ''))),
                'áàâäãåéèêëíìîïóòôöõúùûüñç', 'aaaaaaeeeeiiiiooooouuuunc') END AS clave
          FROM aeropuertos a
          JOIN paises p ON p.id = a.pais_id
          WHERE a.archivado_en IS NULL AND a.iata IS NOT NULL
        ),
        pedido AS (SELECT id, pais_id, clave FROM aeropuertos_ciudad WHERE iata = ${iata})
        SELECT (SELECT COUNT(*) FROM pedido)::int4 AS coincidencias,
          a.id, a.iata, a.nombre, a.ciudad_visible AS ciudad, a.latitud, a.longitud,
          a.pais, a.codigo_iso AS "codigoIsoPais", a.iata = ${iata} AS pedido
        FROM aeropuertos_ciudad a
        JOIN pedido ON pedido.pais_id = a.pais_id AND pedido.clave = a.clave
        WHERE a.iata = ${iata} OR EXISTS (
          SELECT 1 FROM rutas r
          WHERE (r.destino_id = a.id OR r.origen_id = a.id) AND r.archivado_en IS NULL
        )
        ORDER BY pedido DESC, a.iata
      `
        .returnsRow(FILA_AEROPUERTO)
        .build(),
    );
  }

  /**
   * Rutas directas vigentes que llegan a esos aeropuertos, con su origen y la cantidad de
   * aerolíneas que la operan. La puntualidad la agrega OtpService (fuente única del OTP).
   */
  async llegadasDirectas(destinoIds: string[]): Promise<LlegadaDirecta[]> {
    const { db } = this.prisma;
    return db.query(
      db.raw.sql`
        SELECT o.id AS "origenId", o.iata AS "origenIata", o.nombre AS "origenNombre",
          o.ciudad AS "origenCiudad", po.nombre AS "origenPais",
          d.id AS "destinoId", d.iata AS "destinoIata",
          COUNT(DISTINCT COALESCE(f.aerolinea_id, f.codigo_aerolinea, f.id))::int4 AS aerolineas
        FROM rutas r
        JOIN aeropuertos o ON o.id = r.origen_id AND o.archivado_en IS NULL
        JOIN aeropuertos d ON d.id = r.destino_id
        JOIN paises po ON po.id = o.pais_id
        JOIN ofertas_ruta f ON f.ruta_id = r.id AND f.archivado_en IS NULL AND f.escalas = 0
        LEFT JOIN aerolineas al ON al.id = f.aerolinea_id
        WHERE r.destino_id IN (SELECT jsonb_array_elements_text(${JSON.stringify(destinoIds)}::jsonb))
          AND r.archivado_en IS NULL
          AND (f.aerolinea_id IS NULL OR al.archivado_en IS NULL)
        GROUP BY o.id, po.nombre, d.id
        ORDER BY o.iata NULLS LAST, d.iata
      `
        .returnsRow(FILA_LLEGADA)
        .build(),
    );
  }

  /**
   * Distancia ortodrómica (km, PostGIS) de cada punto al centro. Los puntos son datos
   * externos (eventos GDACS): viajan como un parámetro JSON, nunca interpolados.
   */
  async distanciasKm(
    centro: { lat: number; lon: number },
    puntos: { id: string; lat: number; lon: number }[],
  ): Promise<Map<string, number>> {
    if (!puntos.length) return new Map();
    const { db } = this.prisma;
    const filas = await db.query(
      db.raw.sql`
        SELECT p->>'id' AS id,
          ST_DistanceSphere(
            ST_SetSRID(ST_MakePoint(${centro.lon}::float8, ${centro.lat}::float8), 4326),
            ST_SetSRID(ST_MakePoint((p->>'lon')::float8, (p->>'lat')::float8), 4326)
          ) / 1000 AS km
        FROM jsonb_array_elements(${JSON.stringify(puntos)}::jsonb) AS p
      `
        .returnsRow({ id: 'pg/text@1', km: 'pg/float8@1' })
        .build(),
    );
    return new Map(filas.map(({ id, km }) => [id, km]));
  }

  /**
   * Distancias ortodrómicas en km entre todos los puntos (`matriz[i][j]`), para agrupar el
   * itinerario. Con 20 paradas como máximo son 400 pares: una sola consulta.
   */
  async matrizDistanciasKm(
    puntos: { lat: number; lon: number }[],
  ): Promise<number[][]> {
    const matriz = puntos.map(() => puntos.map(() => 0));
    if (puntos.length < 2) return matriz;
    const { db } = this.prisma;
    const filas = await db.query(
      db.raw.sql`
        WITH p AS (
          SELECT (orden - 1)::int4 AS i,
            ST_SetSRID(ST_MakePoint((punto->>'lon')::float8, (punto->>'lat')::float8), 4326) AS geo
          FROM jsonb_array_elements(${JSON.stringify(puntos)}::jsonb) WITH ORDINALITY AS t(punto, orden)
        )
        SELECT a.i, b.i AS j, ST_DistanceSphere(a.geo, b.geo) / 1000 AS km
        FROM p a JOIN p b ON a.i < b.i
      `
        .returnsRow({ i: 'pg/int4@1', j: 'pg/int4@1', km: 'pg/float8@1' })
        .build(),
    );
    for (const { i, j, km } of filas) {
      matriz[i][j] = km;
      matriz[j][i] = km;
    }
    return matriz;
  }

  /** Aeropuerto vigente con ese IATA, para nombrar el origen de una cotización; null si no está. */
  aeropuertoPorIata(iata: string) {
    return this.prisma.models.Aeropuerto.where({ iata, archivadoEn: null })
      .select('id', 'iata', 'nombre', 'ciudad')
      .orderBy((a) => a.id.asc())
      .first();
  }

  /** Nombre del catálogo de cada aerolínea vigente por su IATA. */
  async nombresAerolineas(iatas: string[]): Promise<Map<string, string>> {
    if (!iatas.length) return new Map();
    const filas = await this.prisma.models.Aerolinea.where((a) =>
      a.iata.in(iatas),
    )
      .where({ archivadoEn: null })
      .select('iata', 'nombre')
      .all();
    return new Map(
      filas.flatMap(({ iata, nombre }) => (iata ? [[iata, nombre]] : [])),
    );
  }
}
