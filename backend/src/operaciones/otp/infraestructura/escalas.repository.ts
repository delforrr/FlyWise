import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';
import type { ParRutaDto } from '../dto/consulta-mapa.dto.js';
import type { CandidataEscala, TramoMedido } from '../dominio/escalas.js';

/** Un desvío mayor que este múltiplo de la distancia directa no es una alternativa razonable. */
export const DESVIO_MAXIMO = 1.6;
/** Candidatas que se leen antes de ordenar por OTP combinado. */
const CANDIDATAS_MAXIMAS = 60;

const FILA = {
  id: 'pg/text@1',
  iata: 'pg/text@1',
  nombre: 'pg/text@1',
  ciudad: 'pg/text@1',
  pais: 'pg/text@1',
  distancia1: 'pg/float8@1',
  distancia2: 'pg/float8@1',
  puntuales1: 'pg/int4@1',
  elegibles1: 'pg/int4@1',
  vuelos1: 'pg/int4@1',
  puntuales2: 'pg/int4@1',
  elegibles2: 'pg/int4@1',
  vuelos2: 'pg/int4@1',
} as const;

/**
 * SQL parametrizado de las candidatas: aeropuertos X con vuelo directo vigente A→X y
 * X→B (ofertas sin escalas ni archivar), sin desvíos excesivos, con la distancia de
 * cada tramo y los contadores OTP publicados del mes (un período vacío no mide nada).
 *
 * Los tramos se filtran por A y por B dentro de cada CTE: una sola CTE `directas` usada
 * dos veces se materializaba entera (todas las rutas del catálogo, con derrame a disco).
 * EXPLAIN ANALYZE en la base de desarrollo (36 562 rutas, EZE→X→MAD): ~200–270 ms en
 * frío y ~170 ms en caliente antes; ~70 ms en frío y ~30 ms en caliente después.
 */
function consultaCandidatas(
  prisma: PrismaService,
  par: ParRutaDto,
  periodo: string,
) {
  return prisma.db.raw.sql`
    WITH salidas AS (
      SELECT r.origen_id, r.destino_id
      FROM rutas r
      WHERE r.origen_id = ${par.origenId} AND r.destino_id <> ${par.destinoId}
        AND r.archivado_en IS NULL AND EXISTS (
          SELECT 1 FROM ofertas_ruta o
          WHERE o.ruta_id = r.id AND o.archivado_en IS NULL AND o.escalas = 0
        )
    ),
    llegadas AS (
      SELECT r.origen_id, r.destino_id
      FROM rutas r
      WHERE r.destino_id = ${par.destinoId}
        AND r.archivado_en IS NULL AND EXISTS (
          SELECT 1 FROM ofertas_ruta o
          WHERE o.ruta_id = r.id AND o.archivado_en IS NULL AND o.escalas = 0
        )
    ),
    medidas AS (
      SELECT origen_id, destino_id,
        SUM(vuelos_puntuales)::int4 AS puntuales,
        SUM(vuelos_totales - vuelos_cancelados - vuelos_sin_evidencia)::int4 AS elegibles,
        SUM(vuelos_totales)::int4 AS vuelos
      FROM metricas_ruta
      WHERE periodo = to_date(NULLIF(${periodo}, ''), 'YYYY-MM')
        AND actualizado_en IS NOT NULL AND vuelos_totales > 0
      GROUP BY origen_id, destino_id
    )
    SELECT * FROM (
    SELECT x.id, x.iata, x.nombre, x.ciudad, p.nombre AS pais,
      ST_DistanceSphere(a.ubicacion::geometry, x.ubicacion::geometry) / 1000 AS distancia1,
      ST_DistanceSphere(x.ubicacion::geometry, b.ubicacion::geometry) / 1000 AS distancia2,
      m1.puntuales AS puntuales1, m1.elegibles AS elegibles1, m1.vuelos AS vuelos1,
      m2.puntuales AS puntuales2, m2.elegibles AS elegibles2, m2.vuelos AS vuelos2
    FROM salidas d1
    JOIN llegadas d2 ON d2.origen_id = d1.destino_id
    JOIN aeropuertos a ON a.id = d1.origen_id
    JOIN aeropuertos x ON x.id = d1.destino_id AND x.archivado_en IS NULL
    JOIN aeropuertos b ON b.id = d2.destino_id
    JOIN paises p ON p.id = x.pais_id
    LEFT JOIN medidas m1 ON m1.origen_id = d1.origen_id AND m1.destino_id = d1.destino_id
    LEFT JOIN medidas m2 ON m2.origen_id = d2.origen_id AND m2.destino_id = d2.destino_id
    WHERE ST_DistanceSphere(a.ubicacion::geometry, x.ubicacion::geometry)
        + ST_DistanceSphere(x.ubicacion::geometry, b.ubicacion::geometry)
        <= ${DESVIO_MAXIMO} * ST_DistanceSphere(a.ubicacion::geometry, b.ubicacion::geometry)
    ) c
    -- Primero las que tienen métrica en ambos tramos; el ranking final lo hace el dominio.
    ORDER BY (c.elegibles1 IS NOT NULL AND c.elegibles2 IS NOT NULL) DESC, c.distancia1 + c.distancia2
    LIMIT ${CANDIDATAS_MAXIMAS}
  `
    .returnsRow(FILA)
    .build();
}

function tramo(
  puntuales: number | null,
  elegibles: number | null,
  vuelos: number | null,
): TramoMedido | null {
  return puntuales === null || elegibles === null || vuelos === null
    ? null
    : { puntuales, elegibles, vuelos };
}

@Injectable()
export class EscalasRepository {
  constructor(private readonly prisma: PrismaService) {}

  async candidatas(
    par: ParRutaDto,
    periodo: string | null,
  ): Promise<CandidataEscala[]> {
    const filas = await this.prisma.db.query(
      consultaCandidatas(this.prisma, par, periodo ?? ''),
    );
    return filas.map((f) => ({
      escala: {
        id: f.id,
        iata: f.iata,
        nombre: f.nombre,
        ciudad: f.ciudad,
        pais: f.pais,
      },
      distanciaPrimerTramoKm: f.distancia1,
      distanciaSegundoTramoKm: f.distancia2,
      primerTramo: tramo(f.puntuales1, f.elegibles1, f.vuelos1),
      segundoTramo: tramo(f.puntuales2, f.elegibles2, f.vuelos2),
    }));
  }
}
