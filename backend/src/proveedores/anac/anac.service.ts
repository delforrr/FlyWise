import { ejecutaWorker } from '../../config/rol.js';
import { soloHosts } from '../comun/adaptador/politica-fuentes.js';
import { opcionesTrabajo } from '../../infraestructura/colas/opciones-trabajo.js';
import { COLA_ANAC, PROGRAMADOR_ANAC, TRABAJO_ANAC } from './anac.constants.js';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue, UnrecoverableError } from 'bullmq';
import { avisarCambio } from '../../infraestructura/cache/cambios-publicados.js';
import { vincularAeropuertos } from './aplicacion/vinculacion-aeropuertos.js';
import { exigirCsvPublicable } from './aplicacion/csv-publicable.js';
import { causaDe, ErrorIngesta } from '../../ingesta/aplicacion/causa-fallo.js';
import type { Readable } from 'node:stream';
import { timestampToJson } from '../../infraestructura/postgres/timestamp.js';
import { validateSourceUrl } from '../comun/adaptador/fuente-http.js';
import {
  ANAC_HOST,
  descargarCsvAnac,
  leerMovimientosAnac,
} from './adaptador/lectura-anac.js';
import {
  ActividadRepository,
  snapshotAnacDe,
  type ConfiguracionAnac,
  type SnapshotAnac,
} from './infraestructura/actividad.repository.js';
import {
  CicloEjecucion,
  CONTADORES_EN_CERO,
  mensajeDeError,
} from '../../ingesta/aplicacion/ciclo-ejecucion.js';
import { MAX_MUESTRAS_DESCARTADAS } from '../../ingesta/aplicacion/descartes.js';
import { validarProgramacion } from '../../ingesta/servicios/programacion-servicio.js';
import { SERVICIO_ANAC_ID } from '../../ingesta/servicios/servicios.constants.js';
import { aCargaDto, type CargaDto } from '../comun/carga.dto.js';
import type { EstadoFuenteDto } from '../comun/estado-fuente.dto.js';
import { encolarOFallar } from '../../ingesta/ejecuciones/encolado.js';
import { EjecucionesRepository } from '../../ingesta/ejecuciones/ejecuciones.repository.js';
import type {
  ConfiguracionAnacDto,
  ConsultaActividadDto,
  ConsultaCorrespondenciasDto,
  CorrespondenciaAnacDto,
} from './dto/anac.dto.js';

@Injectable()
export class AnacService implements OnModuleInit {
  private readonly logger = new Logger(AnacService.name);

  constructor(
    private readonly repository: ActividadRepository,
    private readonly registroEjecuciones: EjecucionesRepository,
    private readonly ciclo: CicloEjecucion,
    @InjectQueue(COLA_ANAC) private readonly queue: Queue,
  ) {}

  async onModuleInit() {
    // Siembra, programadores y recuperación son del worker: la API solo encola.
    if (!ejecutaWorker()) return;
    await this.programar(await this.configuracion());
  }

  configuracion(): Promise<ConfiguracionAnac> {
    return this.repository.configuracion();
  }

  async guardarConfiguracion(dto: ConfiguracionAnacDto) {
    this.validarFicha(dto.fichaUrl);
    const config: ConfiguracionAnac = {
      ...(await this.configuracion()),
      ...Object.fromEntries(
        Object.entries(dto).filter(([, valor]) => valor !== undefined),
      ),
    };
    validarProgramacion(config);
    await this.repository.guardarConfiguracion(config);
    await this.programar(config);
    return config;
  }

  private async programar(config: ConfiguracionAnac) {
    if (config.pausado) await this.queue.removeJobScheduler(PROGRAMADOR_ANAC);
    else
      await this.queue.upsertJobScheduler(
        'ANAC',
        { pattern: config.expresionCron, tz: config.zonaHoraria },
        { name: TRABAJO_ANAC.mensual, data: {} },
      );
  }

  private validarFicha(input: string) {
    const url = validateSourceUrl(input, soloHosts(ANAC_HOST));
    if (
      url.hostname !== ANAC_HOST ||
      !/^\/dataset\/[a-zA-Z0-9-]+\/(archivo|resource)\/[a-zA-Z0-9-]+\/?$/.test(
        url.pathname,
      )
    )
      throw new BadRequestException(
        'Se requiere la ficha oficial del recurso anual ANAC',
      );
    return url;
  }

  async ejecutar(periodo: string, solicitanteId?: string, programada = false) {
    const config = await this.configuracion();
    if (programada && config.pausado) return null;
    this.validarFicha(config.fichaUrl);
    return this.encolar(
      {
        conexion: { fichaUrl: config.fichaUrl, periodo },
        mapeoEsquema: [],
        configuracionProgramacion: { maximoReintentos: 2 },
      },
      solicitanteId,
    );
  }

  private async encolar(snapshot: SnapshotAnac, solicitanteId?: string) {
    const job = await this.repository.crearEjecucion(snapshot, solicitanteId);
    await encolarOFallar({
      logger: this.logger,
      encolar: () =>
        this.queue.add(
          TRABAJO_ANAC.importar,
          { ejecucionId: job.id },
          { jobId: job.id, ...opcionesTrabajo({ intentos: 3 }) },
        ),
      marcarFallida: (mensaje) =>
        this.registroEjecuciones.marcarNoEncolada(job.id, mensaje),
      mensaje: 'No fue posible encolar ANAC',
    });
    return { ejecucionId: job.id };
  }

  async reintentar(id: string, solicitanteId: string) {
    const job = await this.repository.ejecucionAnac(id);
    if (!job) throw new NotFoundException('Ejecución ANAC inexistente');
    if (!['completed', 'failed'].includes(job.estado))
      throw new ConflictException('La ejecución todavía está activa');
    const snapshot = snapshotAnacDe(job.instantaneaConfiguracion);
    this.validarFicha(snapshot.conexion.fichaUrl);
    return this.encolar(snapshot, solicitanteId);
  }

  /** Un intento de la cola: descarga el recurso anual y publica el mes pedido. */
  async procesarEjecucion(ejecucionId: string, intento: number) {
    const registro = await this.repository.ejecucionAnacOrThrow(ejecucionId);
    if (registro.estado === 'completed') return;
    const { fichaUrl, periodo } = snapshotAnacDe(
      registro.instantaneaConfiguracion,
    ).conexion;
    return this.ciclo.ejecutar(
      {
        ejecucionId,
        intento,
        desde: registro,
        cambios: CONTADORES_EN_CERO,
        evento: `ANAC ${periodo}: inicio del intento ${intento}`,
      },
      {
        procesar: () => this.descargar(fichaUrl),
        publicar: ({ fuente, uri }) =>
          this.importar(fuente, periodo, ejecucionId, uri),
        desenlace: (error) => {
          const mensaje = mensajeDeError(error, 'Falló la ingesta ANAC');
          const causa = causaDe(error);
          return {
            // La revisión rechazada ya quedó fallida: igual se anota la causa.
            fallo: {
              ejecucionId,
              intento,
              desde: ['running', 'failed'],
              mensaje,
              cambios: { resultado: { causa } },
            },
            // Un mes sin publicar no aparece por insistir: no se reintenta.
            lanzar:
              causa === 'NO_PUBLICADO'
                ? new UnrecoverableError(mensaje)
                : new Error(mensaje),
          };
        },
      },
    );
  }

  async descargar(fichaUrl: string) {
    this.validarFicha(fichaUrl);
    try {
      return await descargarCsvAnac(fichaUrl);
    } catch (error) {
      if (error instanceof ErrorIngesta) throw error;
      throw new ErrorIngesta(
        'FUENTE_NO_DISPONIBLE',
        mensajeDeError(error, 'No se pudo descargar ANAC'),
        { cause: error },
      );
    }
  }

  async importar(
    fuente: Readable,
    periodo: string,
    ejecucionId: string,
    uri: string,
  ) {
    if (!/^(19|20)\d{2}-(0[1-9]|1[0-2])$/.test(periodo))
      throw new BadRequestException('Mes ANAC inválido');
    const job = await this.repository.prepararRevision(
      periodo,
      ejecucionId,
      uri,
    );
    if (!job) {
      fuente.destroy();
      return;
    }
    const conteo = { processed: 0, discarded: 0 };
    let checksum: string;
    try {
      checksum = await this.leerYPublicar(fuente, conteo, {
        periodo,
        ejecucionId,
        uri,
        intento: job.intento,
      });
    } catch (error) {
      await this.repository.rechazarRevision(
        ejecucionId,
        conteo.processed,
        conteo.discarded,
      );
      throw error;
    } finally {
      fuente.destroy();
    }
    await this.trasPublicar(periodo);
    return { ...conteo, checksum };
  }

  /** Lee el CSV acumulando en `conteo` y publica el mes si está completo. */
  private async leerYPublicar(
    fuente: Readable,
    conteo: { processed: number; discarded: number },
    revision: {
      periodo: string;
      ejecucionId: string;
      uri: string;
      intento: number;
    },
  ) {
    const { periodo, ejecucionId, intento } = revision;
    const { checksum, ...lectura } = await leerMovimientosAnac(
      fuente,
      periodo,
      {
        alLote: async (lote) => {
          await this.repository.guardarMovimientos(ejecucionId, lote);
          conteo.processed += lote.length;
        },
        alDescartar: async ({ numeroFila, motivo, fila }) => {
          conteo.discarded++;
          if (conteo.discarded <= MAX_MUESTRAS_DESCARTADAS)
            await this.registroEjecuciones.registrarMuestra({
              ejecucionId,
              intento,
              numeroFila,
              motivo,
              muestraOriginal: JSON.stringify(fila),
            });
        },
      },
    );
    exigirCsvPublicable(lectura, conteo, periodo);
    await this.repository.publicarRevision({
      ...revision,
      checksum,
      filasProcesadas: conteo.processed,
    });
    return checksum;
  }

  /** La publicación ya está confirmada: un fallo al vincular solo se registra. */
  private async trasPublicar(periodo: string) {
    try {
      const vinculados = await vincularAeropuertos(this.repository, periodo);
      this.logger.log(
        `ANAC ${periodo}: ${vinculados} aeropuertos vinculados automáticamente`,
      );
    } catch (error) {
      this.logger.warn(`ANAC ${periodo}: no se pudieron vincular aeropuertos`);
      this.logger.warn(error);
    }
    await avisarCambio('indicadores');
  }

  async consultar(dto: ConsultaActividadDto, conectividad = false) {
    const respuesta = {
      datos: [],
      total: 0,
      pagina: dto.pagina,
      limite: dto.limite,
      resumen: [],
      cobertura: null,
      fuente: 'ANAC — CC BY 4.0',
      metodologia:
        'Movimientos observados en UTC. La conectividad cuenta únicamente despegues.',
    };
    const lectura = await this.repository.leerPublicacion(dto, conectividad);
    if (!lectura) return respuesta;

    const { revision, datos, grupos, totalConexiones } = lectura;
    const resumen = new Map<
      string,
      {
        clasificacion: string;
        movimientos: number;
        despegues: number;
        aterrizajes: number;
      }
    >();
    let movimientos = 0;
    for (const grupo of grupos) {
      const fila = resumen.get(grupo.clasificacion) ?? {
        clasificacion: grupo.clasificacion,
        movimientos: 0,
        despegues: 0,
        aterrizajes: 0,
      };
      movimientos += grupo.movimientos;
      fila.movimientos += grupo.movimientos;
      if (grupo.movimiento === 'DESPEGUE') fila.despegues += grupo.movimientos;
      else fila.aterrizajes += grupo.movimientos;
      resumen.set(grupo.clasificacion, fila);
    }
    return {
      ...respuesta,
      datos,
      total: conectividad ? (totalConexiones[0]?.total ?? 0) : movimientos,
      resumen: [...resumen.values()],
      cobertura: {
        revisionId: revision.id,
        periodo: revision.periodo,
        uri: revision.uri,
        checksum: revision.checksum,
        estado: revision.estado,
        filasProcesadas: revision.filasProcesadas,
        filasDescartadas: revision.filasDescartadas,
        actualizadoEn: timestampToJson(revision.actualizadoEn),
      },
    };
  }

  async ejecuciones(): Promise<CargaDto[]> {
    const [filas, { ids }] = await Promise.all([
      this.repository.ejecuciones(),
      this.registroEjecuciones.vigentes([SERVICIO_ANAC_ID]),
    ]);
    return filas.map((fila) =>
      aCargaDto(fila, {
        reintentaDesde: ['failed', 'completed'],
        vigentes: ids,
      }),
    );
  }

  async estado(): Promise<EstadoFuenteDto> {
    const [{ pausado }, cargas, { periodos }] = await Promise.all([
      this.configuracion(),
      this.ejecuciones(),
      this.registroEjecuciones.vigentes([SERVICIO_ANAC_ID]),
    ]);
    return {
      credencial: null,
      pausado,
      parcial: false,
      esperaCuotaMs: null,
      ultimaCarga: cargas[0] ?? null,
      ultimoPeriodo: periodos.at(-1) ?? null,
    };
  }

  async muestras(id: string, intento?: number) {
    const job = await this.repository.ejecucionAnac(id);
    if (!job) throw new NotFoundException('Ejecución ANAC inexistente');
    const filas = await this.registroEjecuciones.muestras(
      id,
      intento ?? job.intento,
    );
    return filas.map(({ numeroFila, motivo }) => ({ numeroFila, motivo }));
  }

  revisiones(periodo: string) {
    return this.repository.revisiones(periodo);
  }

  opciones(periodo?: string) {
    return this.repository.opciones(periodo);
  }

  async correspondencias(dto: ConsultaCorrespondenciasDto) {
    const { datos, total } = await this.repository.correspondencias(dto);
    return { datos, total, pagina: dto.pagina, limite: dto.limite };
  }

  async resolver(dto: CorrespondenciaAnacDto) {
    const airport = await this.repository.aeropuertoActivo(dto.aeropuertoId);
    if (!airport)
      throw new BadRequestException('Aeropuerto inexistente o archivado');
    await this.repository.vincularIdentidad(dto.codigo, dto.aeropuertoId);
    await avisarCambio('indicadores');
    return dto;
  }
}
