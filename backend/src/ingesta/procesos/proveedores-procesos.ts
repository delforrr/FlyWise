import { ProcesosService } from './procesos.service.js';
import { ColaProcesos } from './cola-procesos.js';
import { ConfiguracionProcesos } from './configuracion-procesos.service.js';
import { EjecucionProcesos } from './ejecucion-procesos.service.js';
import { HistorialProcesos } from './historial-procesos.service.js';
import { MantenimientoProcesos } from './mantenimiento-procesos.service.js';
import { ProgramacionProcesos } from './programacion-procesos.service.js';
import { RecuperacionProcesos } from './recuperacion-procesos.service.js';
import { ServiciosRepository } from './servicios.repository.js';
import { SolicitudesCatalogoRepository } from './solicitudes-catalogo.repository.js';
import { SiembraServicios } from './siembra-servicios.js';
import { SondeoCsv } from './sondeo-csv.js';
import { ValidacionProceso } from './validacion-proceso.js';

/** Servicios de catálogo sin el procesador ni los controladores: las pruebas e2e los arman con su cola. */
export const proveedoresProcesos = [
  ServiciosRepository,
  SolicitudesCatalogoRepository,
  ColaProcesos,
  ValidacionProceso,
  SondeoCsv,
  ProgramacionProcesos,
  EjecucionProcesos,
  RecuperacionProcesos,
  SiembraServicios,
  MantenimientoProcesos,
  ConfiguracionProcesos,
  HistorialProcesos,
  ProcesosService,
];
