import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';
import type { ParRutaDto } from '../dto/consulta-mapa.dto.js';
import type { MesPublicado } from '../dominio/tendencia.js';

const FILA_MES = {
  periodo: 'pg/text@1',
  aerolinea: 'pg/text@1',
  vuelosTotales: 'pg/int4@1',
  vuelosCancelados: 'pg/int4@1',
  vuelosPuntuales: 'pg/int4@1',
  vuelosSinEvidencia: 'pg/int4@1',
  vuelosSinEstado: 'pg/int4@1',
  vuelosDesviados: 'pg/int4@1',
  demoraLlegadaTotalMinutos: 'pg/float8@1',
} as const;

/** Métricas mensuales publicadas de un par dirigido, por aerolínea. */
@Injectable()
export class TendenciaRutaRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Meses publicados del par entre el primer y el último de `periodos` (AAAA-MM, una
   * ventana contigua); las aerolíneas sin IATA se omiten.
   */
  async meses(par: ParRutaDto, periodos: string[]): Promise<MesPublicado[]> {
    if (!periodos.length) return [];
    const ordenados = [...periodos].sort();
    const desde = `${ordenados[0]}-01`;
    const hasta = `${ordenados[ordenados.length - 1]}-01`;
    return this.prisma.db.query(
      this.prisma.db.raw.sql`
        SELECT
          to_char(m.periodo, 'YYYY-MM') AS periodo,
          a.iata AS aerolinea,
          m.vuelos_totales AS "vuelosTotales",
          m.vuelos_cancelados AS "vuelosCancelados",
          m.vuelos_puntuales AS "vuelosPuntuales",
          m.vuelos_sin_evidencia AS "vuelosSinEvidencia",
          m.vuelos_sin_estado AS "vuelosSinEstado",
          m.vuelos_desviados AS "vuelosDesviados",
          m.demora_llegada_total_minutos::float8 AS "demoraLlegadaTotalMinutos"
        FROM metricas_ruta m
        JOIN aerolineas a ON a.id = m.aerolinea_id
        WHERE m.origen_id = ${par.origenId}
          AND m.destino_id = ${par.destinoId}
          AND m.periodo BETWEEN ${desde}::date AND ${hasta}::date
          AND m.actualizado_en IS NOT NULL
          AND m.vuelos_totales > 0
          AND a.iata IS NOT NULL
      `
        .returnsRow(FILA_MES)
        .build(),
    );
  }
}
