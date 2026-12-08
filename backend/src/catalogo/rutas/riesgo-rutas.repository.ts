import type { PrismaService } from '../../infraestructura/postgres/prisma.service.js';
import { paresPorMesDeDatos } from '../../operaciones/otp/infraestructura/mes-de-datos.repository.js';

/** Filtro de riesgo ya resuelto: período efectivo y riesgo máximo (100 − OTP-15) admitido. */
export interface FiltroRiesgo {
  periodo: string;
  riesgoMaximo: number;
}

/** Parámetros de las consultas SQL; sin filtro, `activo` es falso y el resto no se usa. */
export function parametrosRiesgo(filtro?: FiltroRiesgo) {
  return {
    activo: filtro !== undefined,
    fecha: `${filtro?.periodo ?? '1970-01'}-01`,
    maximo: filtro?.riesgoMaximo ?? 100,
  };
}

const FILA_PAR = { origenId: 'pg/text@1', destinoId: 'pg/text@1' } as const;

/**
 * Pares dirigidos, entre los indicados, cuya métrica publicada del período tiene riesgo
 * dentro del máximo. El OTP-15 combina todas las aerolíneas del par (suma de puntuales
 * sobre suma de elegibles) y se compara sin dividir: 100·puntuales ≥ (100 − máximo)·elegibles.
 * Un par sin métrica publicada o sin vuelos elegibles queda fuera.
 */
async function dentroEnElMes(
  prisma: PrismaService,
  pares: { origenId: string; destinoId: string }[],
  filtro: FiltroRiesgo,
) {
  const { fecha, maximo } = parametrosRiesgo(filtro);
  const filas = await prisma.db.query(
    prisma.db.raw.sql`
      SELECT m.origen_id AS "origenId", m.destino_id AS "destinoId"
      FROM metricas_ruta m
      JOIN jsonb_to_recordset(${JSON.stringify(pares)}::jsonb)
        AS p("origenId" text, "destinoId" text)
        ON p."origenId" = m.origen_id AND p."destinoId" = m.destino_id
      WHERE m.periodo = ${fecha}::date AND m.actualizado_en IS NOT NULL AND m.vuelos_totales > 0
      GROUP BY m.origen_id, m.destino_id
      HAVING SUM(m.vuelos_totales - m.vuelos_cancelados - m.vuelos_sin_evidencia) > 0
        AND 100 * SUM(m.vuelos_puntuales)
          >= (100 - ${maximo}::int) * SUM(m.vuelos_totales - m.vuelos_cancelados - m.vuelos_sin_evidencia)
    `
      .returnsRow(FILA_PAR)
      .build(),
  );
  return new Set(
    filas.map(({ origenId, destinoId }) => `${origenId}/${destinoId}`),
  );
}

/** Pares dentro del riesgo máximo, cada uno juzgado con el mes del que salen sus datos. */
export async function paresDentroDeRiesgo(
  prisma: PrismaService,
  pares: { origenId: string; destinoId: string }[],
  filtro: FiltroRiesgo,
) {
  const porMes = await paresPorMesDeDatos(prisma, filtro.periodo, pares);
  const grupos = await Promise.all(
    [...porMes].map(([periodo, delMes]) =>
      dentroEnElMes(prisma, delMes, { ...filtro, periodo }),
    ),
  );
  return new Set(grupos.flatMap((grupo) => [...grupo]));
}
