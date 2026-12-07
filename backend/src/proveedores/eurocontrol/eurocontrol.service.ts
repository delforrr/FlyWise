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
  EUROCONTROL_URLS,
  checksumArchivo,
  descargarLibroEurocontrol,
} from './adaptador/fuente-eurocontrol.js';
import { readEurocontrolWorkbook } from './adaptador/libro-eurocontrol.js';
import type { ConsultaIndicadoresDto } from './dto/indicadores.dto.js';
import { ColaEurocontrol } from './cola-eurocontrol.service.js';
import {
  IndicadoresRepository,
  servicioDe,
  type CambiosFuenteEurocontrol,
} from './infraestructura/indicadores.repository.js';
import {
  CicloEjecucion,
  CONTADORES_EN_CERO,
  mensajeDeError,
} from '../../ingesta/aplicacion/ciclo-ejecucion.js';
import { validarProgramacion } from '../../ingesta/servicios/programacion-servicio.js';
import { encolarOFallar } from '../../ingesta/ejecuciones/encolado.js';
import { EjecucionesRepository } from '../../ingesta/ejecuciones/ejecuciones.repository.js';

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
  descargar(producto: ProductoEurocontrol) {
    return descargarLibroEurocontrol(producto);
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
    return {
      instantaneaId: ejecucionId,
      processed: result.total,
      discarded: 0,
    };
  }
  listar(query: ConsultaIndicadoresDto) {
    return this.repository.listar(query);
  }

  instantaneas(query: ConsultaIndicadoresDto) {
    return this.repository.instantaneas(query);
  }
}
