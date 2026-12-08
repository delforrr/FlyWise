import { ejecutaWorker } from '../../config/rol.js';
import type { ProductoEurocontrol } from './adaptador/fuente-eurocontrol.js';
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import {
  EUROCONTROL_PRODUCTS,
  EUROCONTROL_URLS,
  checksumArchivo,
  descargarLibroEurocontrol,
} from './adaptador/fuente-eurocontrol.js';
import { readEurocontrolWorkbook } from './adaptador/libro-eurocontrol.js';
import type { ConsultaIndicadoresDto } from './dto/indicadores.dto.js';
import { ColaEurocontrol } from './cola-eurocontrol.service.js';
import {
  IndicadoresRepository,
  productoDe,
  servicioDe,
  type CambiosFuenteEurocontrol,
} from './infraestructura/indicadores.repository.js';
import {
  CicloEjecucion,
  CONTADORES_EN_CERO,
  mensajeDeError,
} from '../../ingesta/aplicacion/ciclo-ejecucion.js';
import { causaDe, ErrorIngesta } from '../../ingesta/aplicacion/causa-fallo.js';
import { avisarCambio } from '../../infraestructura/cache/cambios-publicados.js';
import { validarProgramacion } from '../../ingesta/servicios/programacion-servicio.js';
import { aCargaDto, type CargaDto } from '../comun/carga.dto.js';
import type { EstadoFuenteDto } from '../comun/estado-fuente.dto.js';
import { encolarOFallar } from '../../ingesta/ejecuciones/encolado.js';
import { EjecucionesRepository } from '../../ingesta/ejecuciones/ejecuciones.repository.js';

const ETIQUETAS_PRODUCTO: Record<ProductoEurocontrol, string> = {
  network: 'Red europea',
  stakeholder: 'Puntualidad por país y aeropuerto',
};

@Injectable()
export class EurocontrolService implements OnModuleInit {
  private readonly logger = new Logger(EurocontrolService.name);

  constructor(
    private readonly repository: IndicadoresRepository,
    private readonly ejecuciones: EjecucionesRepository,
    private readonly ciclo: CicloEjecucion,
    private readonly cola: ColaEurocontrol,
  ) {}
  async onModuleInit() {
    // Siembra, programadores y recuperación son del worker: la API solo encola.
    if (!ejecutaWorker()) return;
    await this.cola.iniciar();
  }

  async fuentes() {
    const fuentes = await this.repository.fuentes();
    return fuentes.map(({ expresionCron, ...fuente }) => ({
      ...fuente,
      expresionCron,
    }));
  }

  async ejecucionesRecientes(): Promise<CargaDto[]> {
    const servicios = EUROCONTROL_PRODUCTS.map(servicioDe);
    const [filas, { ids }] = await Promise.all([
      this.ejecuciones.recientes(servicios),
      this.ejecuciones.vigentes(servicios),
    ]);
    return filas.map((fila) =>
      aCargaDto(fila, {
        alcance: ETIQUETAS_PRODUCTO[productoDe(fila.servicioId)!],
        reintentaDesde: ['failed'],
        vigentes: ids,
      }),
    );
  }

  async estado(): Promise<EstadoFuenteDto> {
    const [fuentes, cargas] = await Promise.all([
      this.repository.fuentes(),
      this.ejecucionesRecientes(),
    ]);
    const pausadas = fuentes.filter((fuente) => fuente.pausado).length;
    return {
      credencial: null,
      pausado: pausadas === fuentes.length,
      parcial: pausadas > 0 && pausadas < fuentes.length,
      esperaCuotaMs: null,
      ultimaCarga: cargas[0] ?? null,
      ultimoPeriodo: null,
    };
  }

  async actualizarProgramacion(
    producto: ProductoEurocontrol,
    cambios: CambiosFuenteEurocontrol,
  ) {
    const actual = await this.repository.programacion(producto);
    validarProgramacion({
      expresionCron: cambios.expresionCron ?? actual.expresionCron,
      zonaHoraria: cambios.zonaHoraria ?? actual.zonaHoraria,
    });
    await this.repository.actualizarProgramacion(producto, cambios);
    await this.cola.programar(producto);
    return { producto, ...(await this.repository.fuente(producto)) };
  }
  async encolar(
    producto: ProductoEurocontrol,
    solicitanteId?: string,
    scheduled = false,
  ) {
    if (scheduled) {
      const { pausado } = await this.repository.programacion(producto);
      if (pausado) return { pausado: true };
    }
    await this.repository.asegurarServicio(producto);
    const job = await this.ejecuciones.crear(
      {
        servicioId: servicioDe(producto),
        estado: 'pending',
        solicitanteId,
        uriFuente: EUROCONTROL_URLS[producto],
      },
      'Ejecución EUROCONTROL solicitada',
    );
    await encolarOFallar({
      logger: this.logger,
      encolar: () => this.cola.agregarTrabajo(producto, job.id),
      marcarFallida: (mensaje) =>
        this.ejecuciones.marcarNoEncolada(job.id, mensaje),
      mensaje: 'No fue posible encolar EUROCONTROL',
    });
    return { ejecucionId: job.id };
  }
  async reintentar(id: string, solicitanteId?: string) {
    const job = await this.repository.buscarEjecucion(id);
    if (!job)
      throw new NotFoundException('Ejecución EUROCONTROL no encontrada');
    if (job.estado !== 'failed')
      throw new BadRequestException('Sólo se reintentan ejecuciones fallidas');
    return this.encolar(job.producto, solicitanteId);
  }
  /** Un intento de la cola: descarga el libro vigente y publica su instantánea. */
  async procesarEjecucion(
    producto: ProductoEurocontrol,
    ejecucionId: string,
    intentoEnCola: number,
  ) {
    const existente = await this.repository.buscarEjecucion(ejecucionId);
    if (existente?.producto !== producto)
      throw new Error('Ejecución incompatible');
    if (existente.estado === 'completed') return { completed: true };
    const intento = Math.max(existente.intento + 1, intentoEnCola);
    let fuente:
      Awaited<ReturnType<EurocontrolService['descargar']>> | undefined;
    try {
      return await this.ciclo.ejecutar(
        {
          ejecucionId,
          intento,
          desde: existente,
          cambios: CONTADORES_EN_CERO,
          evento: `Inicio EUROCONTROL ${producto}; intento ${intento}`,
        },
        {
          procesar: async () => (fuente = await this.descargar(producto)),
          publicar: ({ path }) =>
            this.importarLibro(producto, path, ejecucionId),
          desenlace: (error) => {
            const mensaje = mensajeDeError(error, 'Falló EUROCONTROL');
            return {
              fallo: {
                ejecucionId,
                intento,
                desde: ['running'],
                mensaje,
                evento: `No se publicó la cobertura parcial: ${mensaje}`,
                cambios: { resultado: { causa: causaDe(error) } },
              },
              lanzar: new Error(mensaje),
            };
          },
        },
      );
    } finally {
      await fuente?.cleanup().catch((error: unknown) => {
        this.logger.warn(`No se pudo limpiar el temporal de ${ejecucionId}`);
        this.logger.warn(error);
      });
    }
  }
  async descargar(producto: ProductoEurocontrol) {
    try {
      return await descargarLibroEurocontrol(producto);
    } catch (error) {
      if (error instanceof ErrorIngesta) throw error;
      throw new ErrorIngesta(
        'FUENTE_NO_DISPONIBLE',
        mensajeDeError(error, 'No se pudo descargar EUROCONTROL'),
        { cause: error },
      );
    }
  }

  async importarLibro(
    producto: ProductoEurocontrol,
    path: string,
    ejecucionId: string,
  ) {
    const job = await this.repository.buscarEjecucion(ejecucionId);
    if (!job || job.estado !== 'running' || job.producto !== producto)
      throw new BadRequestException('Ejecución EUROCONTROL incompatible');
    const checksum = await checksumArchivo(path);
    if (!(await this.repository.prepararInstantanea(ejecucionId)))
      throw new BadRequestException(
        'La ejecución ya tiene una instantánea publicada',
      );
    let processed = 0;
    const result = await readEurocontrolWorkbook(
      path,
      producto,
      async (rows) => {
        processed += rows.length;
        await this.repository.guardarLote(ejecucionId, rows, processed);
      },
    );
    await this.repository.publicar({
      ejecucionId,
      producto,
      intento: job.intento,
      checksum,
      aviso: result.aviso,
      metodologia: result.metadata,
      total: result.total,
    });
    await this.trasPublicar(producto, ejecucionId);
    return {
      instantaneaId: ejecucionId,
      processed: result.total,
      discarded: 0,
    };
  }
  /** La publicación ya está confirmada: un fallo al depurar solo se registra. */
  private async trasPublicar(producto: ProductoEurocontrol, vigente: string) {
    try {
      await this.repository.depurar(producto, vigente);
    } catch (error) {
      this.logger.warn(`No se pudo depurar EUROCONTROL ${producto}`);
      this.logger.warn(error);
    }
    await avisarCambio('indicadores');
  }

  sinCorrespondencia() {
    return this.repository.sinCorrespondencia();
  }

  listar(query: ConsultaIndicadoresDto) {
    return this.repository.listar(query);
  }

  instantaneas(query: ConsultaIndicadoresDto) {
    return this.repository.instantaneas(query);
  }
}
