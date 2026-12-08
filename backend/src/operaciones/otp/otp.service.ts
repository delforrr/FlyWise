import { enLotes } from '../../common/utilidades/lotes.js';
import { LOTE_METRICAS_PENDIENTES } from './aplicacion/recalcular-pendientes.js';
import { OtpRepository } from './infraestructura/otp.repository.js';
import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import { avisarCambio } from '../../infraestructura/cache/cambios-publicados.js';
import { LecturasCacheService } from '../../infraestructura/cache/lecturas-cache.service.js';
import { periodoParaFecha, periodosCerradosMapa } from '../dominio/periodos.js';
import { clasificarOtp, porcentajeOtp } from './dominio/otp.js';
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
} from './dominio/puntualidad-ruta.js';

@Injectable()
export class OtpService {
  constructor(
    private readonly repository: OtpRepository,
    // Opcional: sin caché (pruebas, otros procesos) la lectura va directa a la base.
    @Optional() private readonly cache?: LecturasCacheService,
  ) {}

  async recalcularPendientes() {
    let total = 0;
    for (;;) {
      const lote = await this.repository.recalcularLote();
      total += lote;
      // Cada lote ya está confirmado: publicó métricas visibles al mapa.
      if (lote > 0) await avisarCambio('metricas');
      if (lote < LOTE_METRICAS_PENDIENTES) return total;
    }
  }

  registrarError(error: unknown) {
    return this.repository.registrarError(error);
  }

  /**
   * Período que usa una lectura del mapa: el mes explícito, el que corresponde a
   * la fecha de viaje o, sin ninguno, el último publicado de la ventana.
   */
  async resolverPeriodo({ periodo, fecha }: FiltroPuntualidadDto) {
    if (!fecha) return this.periodoDelMapa(periodo);
    // Un mes aparece una sola vez en la ventana de doce: es su año más reciente.
    return periodoParaFecha(
      fecha,
      await this.repository.periodosPublicados(periodosCerradosMapa()),
    );
  }

  /**
   * Puntualidad publicada de cada par dirigido para el mes pedido, el de la fecha
   * de viaje o, si viene vacío, para el último publicado de la ventana. Un par sin
   * datos ese mes usa los de uno anterior cercano, y lo declara en `datosDe`.
   */
  async leerPuntualidad(filtro: FiltroPuntualidadDto, pares: ParRutaDto[]) {
    const { aerolineaId } = filtro;
    const seleccionado = await this.resolverPeriodo(filtro);
    const [aerolinea, lectura] = await Promise.all([
      aerolineaId ? this.aerolineaFiltrada(aerolineaId) : null,
      this.leerPares(seleccionado, aerolineaId, pares),
    ]);
    return {
      periodo: seleccionado,
      aerolinea,
      /** OTP de cada aerolínea (por IATA) en el par, sin importar el filtro de aerolínea. */
      deAerolineas: (par?: ParRutaDto) =>
        (par && lectura.porAerolinea.get(clavePar(par))) ||
        new Map<string, PuntualidadAerolinea>(),
      /** Sin par, la ruta no tiene muestra propia (por ejemplo, con escalas). */
      de: (par?: ParRutaDto) => {
        const clave = par && clavePar(par);
        return puntualidadRuta(
          seleccionado,
          aerolinea,
          clave ? lectura.metricas.get(clave) : undefined,
          clave ? lectura.datosDe.get(clave) : undefined,
        );
      },
    };
  }

  /** Métricas de cada par leídas del mes del que salen sus datos. */
  private async leerPares(
    periodo: string | null,
    aerolineaId: string | undefined,
    pares: ParRutaDto[],
  ) {
    const metricas = new Map<string, MetricaPublicada>();
    const porAerolinea = new Map<string, Map<string, PuntualidadAerolinea>>();
    const datosDe = new Map<string, string>();
    if (!periodo) return { metricas, porAerolinea, datosDe };
    const porMes = await this.repository.paresPorMesDeDatos(
      periodo,
      pares,
      aerolineaId,
    );
    await Promise.all(
      [...porMes].map(async ([mes, delMes]) => {
        const [deRutas, deAerolineas] = await Promise.all([
          this.metricasDePares(mes, aerolineaId, delMes),
          this.repository.puntualidadPorAerolinea(mes, delMes),
        ]);
        for (const [clave, metrica] of deRutas) metricas.set(clave, metrica);
        for (const [clave, valor] of deAerolineas)
          porAerolinea.set(clave, valor);
        if (mes !== periodo)
          for (const par of delMes) datosDe.set(clavePar(par), mes);
      }),
    );
    return { metricas, porAerolinea, datosDe };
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
    const aerolinea = await this.repository.buscarAerolinea(id);
    if (!aerolinea) throw new BadRequestException('La aerolínea no existe');
    return aerolinea;
  }

  private async metricasDePares(
    periodo: string,
    aerolineaId: string | undefined,
    pares: ParRutaDto[],
  ) {
    const lotes = enLotes(pares, MAX_PARES_MAPA);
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

  private async periodoInicialMapa(periodos: string[]) {
    return (await this.repository.periodosPublicados(periodos))[0] ?? null;
  }

  /**
   * Resumen de la red para la portada: OTP-15 ponderado por vuelos del último período
   * publicado de la ventana, ese período y cuántas rutas y aerolíneas tienen métrica.
   */
  resumen() {
    const periodos = periodosCerradosMapa();
    const leer = () => this.leerResumen(periodos);
    return this.cache
      ? this.cache.leer(
          {
            dominios: ['metricas'],
            recurso: 'metricas-resumen',
            // La ventana de meses cerrados cambia con el calendario, no con una escritura.
            parametros: { ventana: periodos[0] },
            ttlSegundos: 120,
          },
          leer,
        )
      : leer();
  }

  private async leerResumen(periodos: string[]) {
    const periodo = await this.periodoInicialMapa(periodos);
    if (!periodo)
      return {
        periodo: null,
        otp15: null,
        nivel: 'SIN_DATOS' as const,
        rutasConMetrica: 0,
        aerolineasConMetrica: 0,
      };
    const totales = await this.repository.resumenPeriodo(periodo);
    const otp15 = porcentajeOtp(totales.puntuales, totales.elegibles);
    return {
      periodo,
      otp15,
      nivel: clasificarOtp(otp15, totales.elegibles),
      rutasConMetrica: totales.rutas,
      aerolineasConMetrica: totales.aerolineas,
    };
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
      this.repository.periodosPublicados(periodos),
      this.repository.aerolineasConMetricas(periodos),
    ]);
    return {
      periodoInicial: publicados[0] ?? null,
      periodos,
      publicados,
      aerolineas,
    };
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

  consultar(
    consulta: ConsultaMetricasDto,
    pares?: ParRutaDto[],
    administrativo = false,
  ) {
    return this.repository.consultar(consulta, pares, administrativo);
  }
}
