import type { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';

const FILA_RESUMEN = {
  puntuales: 'pg/int4@1',
  elegibles: 'pg/int4@1',
  rutas: 'pg/int4@1',
  aerolineas: 'pg/int4@1',
} as const;

/**
 * Totales publicados de un mes: puntuales y elegibles de OTP-15 (para ponderar por
 * vuelos), pares dirigidos y aerolíneas con métrica. Un mes sin publicar da ceros.
 */
export async function leerResumenPeriodo(
  prisma: PrismaService,
  periodo: string,
) {
  const fecha = `${periodo}-01`;
  const [fila] = await prisma.db.query(
    prisma.db.raw.sql`
      SELECT
        COALESCE(SUM(vuelos_puntuales), 0)::int4 AS puntuales,
        COALESCE(SUM(vuelos_totales - vuelos_cancelados - vuelos_sin_evidencia), 0)::int4 AS elegibles,
        COUNT(DISTINCT (origen_id, destino_id))::int4 AS rutas,
        COUNT(DISTINCT aerolinea_id)::int4 AS aerolineas
      FROM metricas_ruta
      WHERE periodo = ${fecha}::date AND actualizado_en IS NOT NULL AND vuelos_totales > 0
    `
      .returnsRow(FILA_RESUMEN)
      .build(),
  );
  return fila;
}
