import { Injectable } from '@nestjs/common';
import { and } from '@prisma/orm-postgres/orm-client';
import { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';
import type { ConsultaMetricasDto } from '../dto/consulta-metricas.dto.js';
import type { ParRutaDto } from '../dto/consulta-mapa.dto.js';
import { consultarMetricas } from './consulta-metricas.repository.js';
import {
  recalcularMetricasPendientes,
  registrarErrorMetricas,
} from './metricas-pendientes.repository.js';
import { leerResumenPeriodo } from './resumen-metricas.repository.js';
import { paresPorMesDeDatos } from './mes-de-datos.repository.js';
import { leerPuntualidadPorAerolinea } from './puntualidad-aerolinea.repository.js';

/** Acceso a las métricas OTP; agrupa los módulos de consulta y cálculo bajo una sola dependencia. */
@Injectable()
export class OtpRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Abre la transacción de un lote de recálculo y devuelve cuántas métricas recalculó. */
  recalcularLote() {
    return this.prisma.db.transaction(recalcularMetricasPendientes);
  }

  registrarError(error: unknown) {
    return registrarErrorMetricas(this.prisma.db, error);
  }

  consultar(
    consulta: ConsultaMetricasDto,
    pares?: ParRutaDto[],
    administrativo = false,
  ) {
    return consultarMetricas(this.prisma, consulta, pares, administrativo);
  }

  /** Resultado publicado por aerolínea de cada par: clave del par → IATA → OTP-15. */
  puntualidadPorAerolinea(periodo: string, pares: ParRutaDto[]) {
    return leerPuntualidadPorAerolinea(this.prisma, periodo, pares);
  }

  /** Pares agrupados por el mes del que salen sus datos. */
  paresPorMesDeDatos(
    periodo: string,
    pares: ParRutaDto[],
    aerolineaId?: string,
  ) {
    return paresPorMesDeDatos(this.prisma, periodo, pares, aerolineaId);
  }

  /** Totales publicados de un mes, para el resumen público. */
  resumenPeriodo(periodo: string) {
    return leerResumenPeriodo(this.prisma, periodo);
  }

  buscarAerolinea(id: string) {
    return this.prisma.models.Aerolinea.where({ id })
      .select('id', 'nombre')
      .first();
  }

  /** Meses de la ventana con al menos una métrica publicada, del más reciente al más antiguo. */
  async periodosPublicados(periodos: string[]) {
    const filas = await this.prisma.models.MetricaRuta.where((m) =>
      m.periodo.gte(periodos.at(-1) + '-01'),
    )
      .where((m) => m.periodo.lte(periodos[0] + '-01'))
      .where((m) => m.actualizadoEn.isNotNull())
      .where((m) => m.vuelosTotales.gt(0))
      .select('periodo')
      .orderBy((m) => m.periodo.desc())
      .distinctOn('periodo')
      .all();
    return filas.map(({ periodo }) => periodo.slice(0, 7));
  }

  /** Aerolíneas con métricas publicadas en la ventana de meses. */
  async aerolineasConMetricas(periodos: string[]) {
    return await this.prisma.models.Aerolinea.where((a) =>
      a.metricas.some((m) =>
        and(
          m.periodo.gte(periodos.at(-1) + '-01'),
          m.periodo.lte(periodos[0] + '-01'),
          m.actualizadoEn.isNotNull(),
          m.vuelosTotales.gt(0),
        ),
      ),
    )
      .select('id', 'nombre', 'iata')
      .orderBy([(a) => a.nombre.asc(), (a) => a.id.asc()])
      .all();
  }
}
