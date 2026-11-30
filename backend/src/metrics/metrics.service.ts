import { LOTE_METRICAS_PENDIENTES } from './application/recalcular-pendientes.js';
import { FunctionCallExpr } from '@prisma/orm-postgres/relational-core/ast';
import { ExpressionImpl } from '@prisma/orm-postgres/relational-core/expression';
import { and } from '@prisma/orm-postgres/orm-client';
import { consultarContextoRuta } from './contexto-ruta.js';
import { clasificarOtp, elegiblesOtp, porcentajeOtp } from './domain/otp.js';
import {
  recalcularMetricasPendientes,
  registrarErrorMetricas,
} from './metricas-pendientes.store.js';
import type { ContextoRutaDto } from './dto/contexto-ruta.dto.js';
import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import { avisarCambio } from '../cache/cambios-publicados.js';
import { LecturasCacheService } from '../cache/lecturas-cache.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { periodosCerradosMapa } from './periodos-mapa.js';
import type { ConsultaMetricasDto } from './dto/consulta-metricas.dto.js';
import {
  MAX_PARES_MAPA,
  type FiltroPuntualidadDto,
  type ParRutaDto,
} from './dto/consulta-mapa.dto.js';
import {
  clavePar,
  puntualidadRuta,
  type MetricaPublicada,
  type PuntualidadAerolinea,
} from './puntualidad-ruta.js';

@Injectable()
export class MetricsService {
  constructor(
    private readonly prisma: PrismaService,
    // Opcional: sin caché (pruebas, otros procesos) la lectura va directa a la base.
    @Optional() private readonly cache?: LecturasCacheService,
  ) {}

  async recalcularPendientes() {
    let total = 0;
    for (;;) {
      const lote = await this.prisma.db.transaction(
        recalcularMetricasPendientes,
      );
      total += lote;
      // Cada lote ya está confirmado: publicó métricas visibles al mapa.
      if (lote > 0) await avisarCambio('metricas');
      if (lote < LOTE_METRICAS_PENDIENTES) return total;
    }
  }

  registrarError(error: unknown) {
    return registrarErrorMetricas(this.prisma.db, error);
  }

  /**
   * Puntualidad publicada de cada par dirigido para el mes pedido o, si viene
   * vacío, para el último publicado de la ventana. Un mes explícito no se sustituye.
   */
  async leerPuntualidad(
    { periodo, aerolineaId }: FiltroPuntualidadDto,
    pares: ParRutaDto[],
  ) {
    const seleccionado = await this.periodoDelMapa(periodo);
    const [aerolinea, metricas, porAerolinea] = await Promise.all([
      aerolineaId ? this.aerolineaFiltrada(aerolineaId) : null,
      seleccionado
        ? this.metricasDePares(seleccionado, aerolineaId, pares)
        : new Map<string, MetricaPublicada>(),
      seleccionado
        ? this.puntualidadPorAerolinea(seleccionado, pares)
        : new Map<string, Map<string, PuntualidadAerolinea>>(),
    ]);
    return {
      periodo: seleccionado,
      aerolinea,
      /** OTP de cada aerolínea (por IATA) en el par, sin importar el filtro de aerolínea. */
      deAerolineas: (par?: ParRutaDto) =>
        (par && porAerolinea.get(clavePar(par))) ||
        new Map<string, PuntualidadAerolinea>(),
      /** Sin par, la ruta no tiene muestra propia (por ejemplo, con escalas). */
      de: (par?: ParRutaDto) =>
        puntualidadRuta(
          seleccionado,
          aerolinea,
          par && metricas.get(clavePar(par)),
        ),
    };
  }

  /** Resultado publicado por aerolínea de cada par: clave del par → IATA → OTP-15. */
  private async puntualidadPorAerolinea(periodo: string, pares: ParRutaDto[]) {
    const resultado = new Map<string, Map<string, PuntualidadAerolinea>>();
    if (!pares.length) return resultado;
    const { db } = this.prisma;
    const tabla = db.sql.public.metricas_ruta;
    const fecha = periodo + '-01';
    const lotes = Array.from(
      { length: Math.ceil(pares.length / MAX_PARES_MAPA) },
      (_, indice) =>
        pares.slice(indice * MAX_PARES_MAPA, (indice + 1) * MAX_PARES_MAPA),
    );
    const filas = (
      await Promise.all(
        lotes.map((lote) =>
          db.query(
            tabla
              .select()
              .where((m, sql) =>
                sql.and(
                  sql.eq(m.periodo, fecha),
                  sql.ne(m.actualizado_en, null),
                  sql.gt(m.vuelos_totales, 0),
                  sql.or(
                    ...lote.map((par) =>
                      sql.and(
                        sql.eq(m.origen_id, par.origenId),
                        sql.eq(m.destino_id, par.destinoId),
                      ),
                    ),
                  ),
                ),
              )
              .select((m) => ({
                origenId: m.origen_id,
                destinoId: m.destino_id,
                aerolineaId: m.aerolinea_id,
                vuelosTotales: m.vuelos_totales,
                vuelosCancelados: m.vuelos_cancelados,
                vuelosPuntuales: m.vuelos_puntuales,
                vuelosSinEvidencia: m.vuelos_sin_evidencia,
              }))
              .build(),
          ),
        ),
      )
    ).flat();
    if (!filas.length) return resultado;
    const aerolineas = await this.prisma.models.Aerolinea.where((a) =>
      a.id.in([...new Set(filas.map((fila) => fila.aerolineaId))]),
    )
      .select('id', 'iata')
      .all();
    const iataPorId = new Map(aerolineas.map(({ id, iata }) => [id, iata]));
    for (const fila of filas) {
      const iata = iataPorId.get(fila.aerolineaId);
      if (!iata) continue;
      const elegibles = elegiblesOtp(
        fila.vuelosTotales,
        fila.vuelosCancelados,
        fila.vuelosSinEvidencia,
      );
      const otp15 = porcentajeOtp(fila.vuelosPuntuales, elegibles);
      const clave = clavePar(fila);
      const mapa =
        resultado.get(clave) ?? new Map<string, PuntualidadAerolinea>();
      mapa.set(iata, {
        otp15,
        nivel: clasificarOtp(otp15, fila.vuelosTotales),
      });
      resultado.set(clave, mapa);
    }
    return resultado;
  }

  private async periodoDelMapa(periodo?: string) {
    const periodos = periodosCerradosMapa();
    if (!periodo) return this.periodoInicialMapa(periodos);
    if (!periodos.includes(periodo)) {
      throw new BadRequestException(
        'El período debe estar entre los últimos doce meses cerrados',
      );
    }
    return periodo;
  }

  private async aerolineaFiltrada(id: string) {
    const aerolinea = await this.prisma.models.Aerolinea.where({ id })
      .select('id', 'nombre')
      .first();
    if (!aerolinea) throw new BadRequestException('La aerolínea no existe');
    return aerolinea;
  }

  private async metricasDePares(
    periodo: string,
    aerolineaId: string | undefined,
    pares: ParRutaDto[],
  ) {
    const lotes = Array.from(
      { length: Math.ceil(pares.length / MAX_PARES_MAPA) },
      (_, indice) =>
        pares.slice(indice * MAX_PARES_MAPA, (indice + 1) * MAX_PARES_MAPA),
    );
    const respuestas = await Promise.all(
      lotes.map((lote) =>
        this.consultar(
          { periodo, aerolineaId, pagina: 1, limite: MAX_PARES_MAPA },
          lote,
        ),
      ),
    );
    const metricas = new Map<string, MetricaPublicada>();
    for (const { datos } of respuestas)
      for (const fila of datos) metricas.set(clavePar(fila), fila);
    return metricas;
  }

  /** Meses de la ventana con al menos una métrica publicada, del más reciente al más antiguo. */
  private async periodosPublicadosMapa(periodos: string[]) {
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

  private async periodoInicialMapa(periodos: string[]) {
    return (await this.periodosPublicadosMapa(periodos))[0] ?? null;
  }

  opcionesMapa() {
    const periodos = periodosCerradosMapa();
    const leer = () => this.leerOpcionesMapa(periodos);
    return this.cache
      ? this.cache.leer(
          {
            dominios: ['metricas', 'catalogo'],
            recurso: 'mapa-opciones',
            // La ventana de meses cerrados cambia con el calendario, no con una escritura.
            parametros: { ventana: periodos[0] },
            ttlSegundos: 120,
          },
          leer,
        )
      : leer();
  }

  private async leerOpcionesMapa(periodos: string[]) {
    const [publicados, aerolineas] = await Promise.all([
      this.periodosPublicadosMapa(periodos),
      this.listarAerolineasDelMapa(periodos),
    ]);
    return {
      periodoInicial: publicados[0] ?? null,
      periodos,
      publicados,
      aerolineas,
    };
  }

  private listarAerolineasDelMapa(periodos: string[]) {
    return this.prisma.models.Aerolinea.where((a) =>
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

  contextoRuta(consulta: ContextoRutaDto) {
    if (!periodosCerradosMapa().includes(consulta.periodo)) {
      throw new BadRequestException(
        'El período debe estar entre los últimos doce meses cerrados',
      );
    }
    return consultarContextoRuta(this.prisma.db, consulta);
  }

  /** Lectura administrativa de la métrica mensual a la que contribuye una operación. */
  async metricaDeOperacion(operacion: {
    fechaVuelo: string;
    origenId: string;
    destinoId: string;
    aerolineaId: string;
  }) {
    const { datos } = await this.consultar(
      {
        periodo: operacion.fechaVuelo.slice(0, 7),
        origenId: operacion.origenId,
        destinoId: operacion.destinoId,
        aerolineaId: operacion.aerolineaId,
        pagina: 1,
        limite: 1,
      },
      undefined,
      true,
    );
    return datos[0] ?? null;
  }

  async consultar(
    consulta: ConsultaMetricasDto,
    pares?: ParRutaDto[],
    administrativo = false,
  ) {
    const { periodo, origenId, destinoId, aerolineaId, pagina, limite } =
      consulta;
    const { db } = this.prisma;
    const fecha = periodo + '-01';
    if (pares?.length === 0) return { datos: [], total: 0, pagina, limite };
    const tabla = db.sql.public.metricas_ruta;
    const base = tabla
      .select()
      .where((m, sql) =>
        sql.and(
          sql.eq(m.periodo, fecha),
          ...(origenId ? [sql.eq(m.origen_id, origenId)] : []),
          ...(destinoId ? [sql.eq(m.destino_id, destinoId)] : []),
          ...(aerolineaId ? [sql.eq(m.aerolinea_id, aerolineaId)] : []),
          ...(!administrativo
            ? [sql.ne(m.actualizado_en, null), sql.gt(m.vuelos_totales, 0)]
            : []),
        ),
      );
    const filtradas = pares
      ? base.where((m, sql) =>
          sql.or(
            ...pares.map((par) =>
              sql.and(
                sql.eq(m.origen_id, par.origenId),
                sql.eq(m.destino_id, par.destinoId),
              ),
            ),
          ),
        )
      : base;
    const agrupar = (query: typeof base) =>
      query.select((m) => ({ origenId: m.origen_id, destinoId: m.destino_id }));
    const consultaDatos = agrupar(filtradas)
      .select((m, sql) => ({
        vuelosTotales: sql.sum(m.vuelos_totales),
        vuelosCancelados: sql.sum(m.vuelos_cancelados),
        vuelosDesviados: sql.sum(m.vuelos_desviados),
        vuelosPuntuales: sql.sum(m.vuelos_puntuales),
        vuelosSinEvidencia: sql.sum(m.vuelos_sin_evidencia),
        vuelosSinEstado: sql.sum(m.vuelos_sin_estado),
        demoraLlegadaTotalMinutos: sql.sum(m.demora_llegada_total_minutos),
        actualizadoEn: sql.min(m.actualizado_en),
        ...(administrativo && {
          errorActualizacion: sql.max(m.error_actualizacion),
          pendiente: new ExpressionImpl(
            FunctionCallExpr.of('bool_or', [m.pendiente.buildAst()]),
            m.pendiente.returnType,
          ),
        }),
        fuentes: new ExpressionImpl(
          FunctionCallExpr.of('jsonb_agg', [m.fuentes.buildAst()]),
          m.fuentes.returnType,
        ),
      }))
      .groupBy('origenId', 'destinoId')
      .orderBy('origenId')
      .orderBy('destinoId')
      .limit(limite)
      .offset((pagina - 1) * limite);
    const contarPares = (query: typeof base) =>
      db.query(
        tabla
          .as('metrica')
          .lateralJoin('resumen', (lateral) =>
            lateral
              .from(agrupar(query).groupBy('origenId', 'destinoId').as('pares'))
              .select('total', (_m, sql) => sql.count()),
          )
          .select('total')
          .where((m, sql) => sql.eq(m.metrica.periodo, fecha))
          .limit(1)
          .build(),
      );

    const [rows, conteo] = await Promise.all([
      db.query(consultaDatos.build()),
      contarPares(filtradas),
    ]);
    const datos = rows.map((row) => {
      const vuelosTotales = row.vuelosTotales ?? 0;
      const vuelosCancelados = row.vuelosCancelados ?? 0;
      const vuelosSinEvidencia = row.vuelosSinEvidencia ?? 0;
      const vuelosElegiblesOtp = elegiblesOtp(
        vuelosTotales,
        vuelosCancelados,
        vuelosSinEvidencia,
      );
      return {
        origenId: row.origenId,
        destinoId: row.destinoId,
        vuelosTotales,
        vuelosCancelados,
        vuelosDesviados: row.vuelosDesviados ?? 0,
        vuelosPuntuales: row.vuelosPuntuales ?? 0,
        demoraLlegadaTotalMinutos: Number(row.demoraLlegadaTotalMinutos),
        ...(administrativo && {
          pendiente: row.pendiente,
          errorActualizacion: row.errorActualizacion,
        }),
        actualizadoEn: row.actualizadoEn,
        periodo,
        aerolineaId: aerolineaId ?? null,
        vuelosOperados:
          vuelosTotales - vuelosCancelados - (row.vuelosSinEstado ?? 0),
        vuelosSinEvidencia,
        vuelosElegiblesOtp,
        otp15: porcentajeOtp(row.vuelosPuntuales ?? 0, vuelosElegiblesOtp),
        fuentes: [...new Set((row.fuentes as string[][]).flat())].sort(),
      };
    });
    const total =
      pares && !rows.length && pagina > 1
        ? ((await contarPares(base))[0]?.total ?? 0)
        : (conteo[0]?.total ?? 0);
    return { datos, total, pagina, limite };
  }
}
