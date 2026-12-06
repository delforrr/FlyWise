import { Injectable } from '@nestjs/common';
import { and, not, or } from '@prisma/orm-postgres/orm-client';
import { desplazamiento } from '../../../common/utilidades/paginacion.js';
import { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';

interface ConsultaCambios {
  /** Mes `YYYY-MM` de las métricas. */
  periodo: string;
  proveedor: string;
  /** Ids de los servicios del proveedor: sus propias ejecuciones no cuentan como cambio. */
  propios: string[];
  /** Si se indica, solo esos tramos; el llamador resuelve el caso de lista vacía. */
  tramos?: { origenId: string; destinoId: string }[] | null;
  pagina: number;
  limite: number;
}

/** Métricas del mes que otra fuente cambió respecto de lo que cargó un servicio de operaciones. */
@Injectable()
export class CambiosMetricasRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listar({
    periodo,
    proveedor,
    propios,
    tramos,
    pagina,
    limite,
  }: ConsultaCambios) {
    let metricas = this.prisma.models.MetricaRuta.where({
      periodo: periodo + '-01',
    }).where((m) =>
      or(
        m.ejecucion.some((e) => not(e.servicioId.in(propios))),
        and(
          m.ejecucionId.isNull(),
          m.actualizadoEn.isNotNull(),
          m.vuelosTotales.gt(0),
          not(m.fuentes.eq(['Administrativa'])),
          not(m.fuentes.eq([proveedor])),
        ),
      ),
    );
    if (tramos)
      metricas = metricas.where((m) =>
        or(
          ...tramos.map((tramo) =>
            and(m.origenId.eq(tramo.origenId), m.destinoId.eq(tramo.destinoId)),
          ),
        ),
      );
    const [datos, { total }] = await Promise.all([
      metricas
        .select('origenId', 'destinoId', 'aerolineaId', 'fuentes')
        .include('origen', (a) => a.select('nombre', 'iata'))
        .include('destino', (a) => a.select('nombre', 'iata'))
        .include('aerolinea', (a) => a.select('nombre'))
        .include('ejecucion', (e) =>
          e.select('id').include('servicio', (s) => s.select('proveedor')),
        )
        .orderBy([
          (m) => m.origenId.asc(),
          (m) => m.destinoId.asc(),
          (m) => m.aerolineaId.asc(),
        ])
        .offset(desplazamiento({ pagina, limite }))
        .limit(limite)
        .all(),
      metricas.aggregate((m) => ({ total: m.count() })),
    ]);
    return { datos, total };
  }
}
