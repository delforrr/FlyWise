import { ConflictException, Injectable, Logger } from '@nestjs/common';
import {
  claveDirigida,
  type TramoDirigido,
} from '../../catalogo/dominio/popularidad-rutas.js';
import { PopularidadRutasRepository } from '../../catalogo/rutas/popularidad-rutas.repository.js';
import type { ServicioAdmitido } from '../../ingesta/servicios/admision-operaciones.js';
import { DisparoOmitido } from '../../ingesta/servicios/programacion-servicio.js';
import { PROCESO_OAG_ID } from '../../ingesta/servicios/servicios.constants.js';
import { mesesCerrados } from '../../operaciones/dominio/periodos.js';
import { alcanceDe } from './aplicacion/alcance-oag.js';
import {
  DURACION_TANDA_MS,
  estadoCampania,
  OBJETIVO_RUTAS_OAG,
  planMensualOag,
  PROGRAMACION_OAG,
  proximoLote,
  tandaContinua,
} from './aplicacion/campania-oag.js';
import { ConsumoOagService } from './consumo-oag.service.js';
import { CampaniaOagRepository } from './infraestructura/campania-oag.repository.js';
import { SolicitudesOag } from './solicitudes-oag.service.js';

/** Meses durante los que una ruta sin datos no se vuelve a probar. */
const MESES_SIN_REINTENTAR = 3;

/** Un lote de la tanda: de qué mes, para qué servicio y hasta cuándo se encadenan. */
interface PedidoLote {
  periodo: string;
  hasta: number;
  servicio: ServicioAdmitido;
  solicitanteId?: string;
}

/** Último mes cerrado: el que carga la tanda cuando no se indica otro. */
const ultimoMesCerrado = () =>
  mesesCerrados(PROGRAMACION_OAG.zonaHoraria, 1)[0];

@Injectable()
export class CampaniaOag {
  private readonly logger = new Logger(CampaniaOag.name);
  /** Última ejecución ya evaluada para encadenar: el barrido corre cada pocos segundos. */
  private revisada?: string;

  constructor(
    private readonly historial: CampaniaOagRepository,
    private readonly popularidad: PopularidadRutasRepository,
    private readonly consumo: ConsumoOagService,
    private readonly solicitudes: SolicitudesOag,
  ) {}

  /** Hasta cuándo OAG pidió no llamarlo (ISO 8601); null si se puede ya. La tanda abierta espera hasta entonces. */
  async esperaCuotaHasta() {
    const ms = await this.consumo.esperaMs();
    return ms > 0 ? new Date(Date.now() + ms).toISOString() : null;
  }

  /** Abre una tanda de media hora con lo que falta del mes. */
  async abrirTanda(
    periodo: string,
    servicio: ServicioAdmitido,
    solicitanteId?: string,
  ) {
    const ejecucion = await this.cargarLote({
      periodo,
      servicio,
      solicitanteId,
      hasta: Date.now() + DURACION_TANDA_MS,
    });
    if (ejecucion) return ejecucion;
    if (servicio.disparo) throw new DisparoOmitido();
    throw new ConflictException(
      'No hay nada para cargar: el mes está cubierto o solo queda la reserva de llamadas',
    );
  }

  /** Tanda pedida desde el panel de OAG: el último mes cerrado, con el servicio del sistema. */
  async importar(solicitanteId: string) {
    const servicio = await this.historial.servicioActivo(PROCESO_OAG_ID);
    if (!servicio) throw new ConflictException('El servicio OAG está pausado');
    return this.abrirTanda(ultimoMesCerrado(), servicio, solicitanteId);
  }

  /** Tras publicar un lote, encadena el siguiente si la tanda sigue abierta. */
  async continuar() {
    const lote = await this.loteTerminado();
    if (!lote) return;
    const servicio = await this.historial.servicioActivo(PROCESO_OAG_ID);
    if (!servicio) return;
    try {
      await this.cargarLote({ ...lote, servicio });
    } catch (error) {
      this.logger.warn(`La tanda OAG no continuó: ${String(error)}`);
    }
  }

  /** Mes y límite de la tanda, si el último lote recién terminado permite seguirla. */
  private async loteTerminado() {
    const ultima = await this.historial.ultimaEjecucion();
    if (!ultima || ultima.id === this.revisada) return null;
    if (['pending', 'running', 'ready'].includes(ultima.estado)) return null;
    this.revisada = ultima.id;
    const alcance = alcanceDe(ultima.instantaneaConfiguracion);
    const hasta = alcance?.campania?.hasta;
    if (!alcance || !hasta || !tandaContinua({ ...ultima, hasta })) return null;
    return { periodo: alcance.periodo, hasta };
  }

  /** Cuánto lleva cubierto el mes y cuánto queda para cargarlo. */
  async resumen(periodo = ultimoMesCerrado()) {
    const [estado, consumo] = await Promise.all([
      this.estado(periodo),
      this.consumo.leer(),
    ]);
    return {
      periodo,
      objetivo: OBJETIVO_RUTAS_OAG,
      cargadas: estado.cargadas,
      sinDatos: estado.sinDatos,
      llamadasRestantes: consumo.restantes,
      quedaPorCargar: proximoLote(estado, consumo.restantes).length > 0,
    };
  }

  /** Rutas sin datos de los últimos meses, para que el mapa las reemplace. */
  async rutasSinDatos(periodo = ultimoMesCerrado()) {
    const coberturas = await this.historial.coberturas(
      mesesHasta(periodo, MESES_SIN_REINTENTAR),
    );
    return new Set(
      coberturas
        .filter(({ estado }) => estado === 'sin-datos')
        .map(claveDirigida),
    );
  }

  private async estado(periodo: string) {
    const [sistema, pares, delMes, sinDatos] = await Promise.all([
      this.historial.servicioSistema(),
      this.popularidad.leerPares(),
      this.historial.coberturas([periodo]),
      this.rutasSinDatos(periodo),
    ]);
    const fijas: TramoDirigido[] = sistema.tramos ?? [];
    return estadoCampania(planMensualOag(pares, fijas), periodo, {
      delMes,
      sinDatos,
    });
  }

  private async cargarLote({
    periodo,
    hasta,
    servicio,
    solicitanteId,
  }: PedidoLote) {
    const [estado, consumo] = await Promise.all([
      this.estado(periodo),
      this.consumo.leer(),
    ]);
    const lote = proximoLote(estado, consumo.restantes);
    if (!lote.length) return null;
    return this.solicitudes.ejecutarMuestra(
      lote.map((tramo) => ({ ...tramo, periodo })),
      { hasta },
      { servicio, solicitanteId },
    );
  }
}

/** Los `cantidad` meses (`AAAA-MM`) que terminan en `periodo`. */
function mesesHasta(periodo: string, cantidad: number) {
  const [anio, mes] = periodo.split('-').map(Number);
  return Array.from({ length: cantidad }, (_, n) =>
    new Date(Date.UTC(anio, mes - 1 - n)).toISOString().slice(0, 7),
  );
}
