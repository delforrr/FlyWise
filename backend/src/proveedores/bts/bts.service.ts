import { ejecutaWorker } from '../../config/rol.js';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import type { PoblacionBtsDto } from '../../operaciones/otp/dto/poblacion-bts.dto.js';
import type { ConsultaTramosDto } from '../../operaciones/otp/dto/consulta-tramos.dto.js';
import { ConsultasBts } from './consultas-bts.service.js';
import type {
  ConsultaBtsDto,
  CorrespondenciaBtsDto,
  RechazoCorrespondenciaBtsDto,
  RechazoPendientesBtsDto,
} from './dto/bts.dto.js';
import { EjecucionesBts, type OrigenBts } from './ejecuciones-bts.service.js';
import type { FuenteMesBts } from './importar-mes-bts.service.js';
import { ProcesarBts } from './procesar-bts.service.js';
import { RecuperacionBts } from './recuperacion-bts.service.js';

/** Punto de entrada de BTS para el controlador, el procesador y el ejecutor registrado. */
@Injectable()
export class BtsService implements OnModuleInit {
  constructor(
    private readonly solicitudes: EjecucionesBts,
    private readonly recuperacion: RecuperacionBts,
    private readonly consultas: ConsultasBts,
    private readonly importador: ProcesarBts,
  ) {}

  onModuleInit() {
    // Siembra, programadores y recuperación son del worker: la API solo encola.
    if (!ejecutaWorker()) return;
    return this.recuperacion.iniciar();
  }

  recuperar() {
    return this.recuperacion.recuperar();
  }

  ejecutar(
    periodo: string | undefined,
    solicitanteId?: string,
    autorizarCambioFuente: PoblacionBtsDto[] = [],
    origen: OrigenBts = {},
  ) {
    return this.solicitudes.ejecutar(
      periodo,
      solicitanteId,
      autorizarCambioFuente,
      origen,
    );
  }

  reintentar(id: string, solicitanteId?: string) {
    return this.solicitudes.reintentar(id, solicitanteId);
  }

  ejecuciones() {
    return this.solicitudes.listar();
  }

  descartes(id: string, intento?: number) {
    return this.solicitudes.descartes(id, intento);
  }

  cobertura() {
    return this.consultas.cobertura();
  }

  tramos(consulta: ConsultaTramosDto) {
    return this.consultas.tramos(consulta);
  }

  pendientes(dto: ConsultaBtsDto) {
    return this.consultas.pendientes(dto);
  }

  resolver(dto: CorrespondenciaBtsDto) {
    return this.consultas.resolver(dto);
  }

  rechazarTodo(dto: RechazoPendientesBtsDto) {
    return this.consultas.rechazarTodo(dto);
  }

  rechazar(dto: RechazoCorrespondenciaBtsDto) {
    return this.consultas.rechazar(dto);
  }

  importar(
    ejecucionId: string,
    periodo: string,
    path?: string,
    quedanIntentos = false,
  ) {
    return this.importador.importar(ejecucionId, periodo, path, quedanIntentos);
  }

  procesar(
    ejecucionId: string,
    periodo: string,
    source: FuenteMesBts,
    quedanIntentos = false,
  ) {
    return this.importador.procesar(ejecucionId, periodo, source, {
      quedanIntentos,
    });
  }
}
