import { ejecutaWorker } from '../../config/rol.js';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import type { DisparoServicio } from '../servicios/programacion-servicio.js';
import type { ArchivoSubido } from './cargas-archivo.js';
import { ConfiguracionProcesos } from './configuracion-procesos.service.js';
import type {
  ActualizarProcesoDto,
  ConexionProcesoDto,
  CrearProcesoDto,
} from './dto/proceso.dto.js';
import { EjecucionProcesos } from './ejecucion-procesos.service.js';
import { HistorialProcesos } from './historial-procesos.service.js';
import { MantenimientoProcesos } from './mantenimiento-procesos.service.js';

/** Punto de entrada de los servicios de catálogo para controladores, procesadores y proveedores. */
@Injectable()
export class ProcesosService implements OnModuleInit {
  constructor(
    private readonly configuracion: ConfiguracionProcesos,
    private readonly ejecucionProcesos: EjecucionProcesos,
    private readonly historialProcesos: HistorialProcesos,
    private readonly mantenimiento: MantenimientoProcesos,
  ) {}

  onModuleInit() {
    // Siembra, programadores y recuperación son del worker: la API solo encola.
    if (!ejecutaWorker()) return;
    return this.mantenimiento.iniciar();
  }

  recuperar() {
    return this.mantenimiento.recuperar();
  }

  listar() {
    return this.configuracion.listar();
  }

  buscar(id: string) {
    return this.configuracion.buscar(id);
  }

  crear(dto: CrearProcesoDto) {
    return this.configuracion.crear(dto);
  }

  actualizar(id: string, patch: ActualizarProcesoDto) {
    return this.configuracion.actualizar(id, patch);
  }

  archivar(id: string) {
    return this.configuracion.archivar(id);
  }

  probar(dto: ConexionProcesoDto) {
    return this.configuracion.probar(dto);
  }

  validarConfiguracion(fuente: string, configuration: unknown) {
    return this.configuracion.validarConfiguracion(fuente, configuration);
  }

  ejecutar(id: string, solicitanteId?: string, disparo?: DisparoServicio) {
    return this.ejecucionProcesos.ejecutar(id, solicitanteId, disparo);
  }

  ejecutarArchivo(id: string, archivo: ArchivoSubido, solicitanteId: string) {
    return this.ejecucionProcesos.ejecutarArchivo(id, archivo, solicitanteId);
  }

  reintentar(id: string, solicitanteId: string) {
    return this.ejecucionProcesos.reintentar(id, solicitanteId);
  }

  historial(servicioId?: string) {
    return this.historialProcesos.historial(servicioId);
  }

  ejecucion(id: string) {
    return this.historialProcesos.ejecucion(id);
  }

  eventos(id: string) {
    return this.historialProcesos.eventos(id);
  }

  muestras(id: string, intento?: number) {
    return this.historialProcesos.muestras(id, intento);
  }
}
