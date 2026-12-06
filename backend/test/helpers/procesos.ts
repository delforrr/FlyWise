import type { Queue } from 'bullmq';
import { EjecucionesRepository } from '../../src/ingesta/ejecuciones/ejecuciones.repository.js';
import { RecuperacionEjecuciones } from '../../src/ingesta/ejecuciones/recuperacion.js';
import type { PrismaService } from '../../src/infraestructura/postgres/prisma.service.js';
import { HistorialEjecucionesRepository } from '../../src/ingesta/ejecuciones/historial-ejecuciones.repository.js';
import { ServiciosRepository } from '../../src/ingesta/procesos/servicios.repository.js';
import { SolicitudesCatalogoRepository } from '../../src/ingesta/procesos/solicitudes-catalogo.repository.js';
import { ColaProcesos } from '../../src/ingesta/procesos/cola-procesos.js';
import { ConfiguracionProcesos } from '../../src/ingesta/procesos/configuracion-procesos.service.js';
import { EjecucionProcesos } from '../../src/ingesta/procesos/ejecucion-procesos.service.js';
import { HistorialProcesos } from '../../src/ingesta/procesos/historial-procesos.service.js';
import { MantenimientoProcesos } from '../../src/ingesta/procesos/mantenimiento-procesos.service.js';
import { ProcesosService } from '../../src/ingesta/procesos/procesos.service.js';
import { ProgramacionProcesos } from '../../src/ingesta/procesos/programacion-procesos.service.js';
import { RecuperacionProcesos } from '../../src/ingesta/procesos/recuperacion-procesos.service.js';
import { RegistroEjecutores } from '../../src/ingesta/procesos/registro-ejecutores.js';
import { SiembraServicios } from '../../src/ingesta/procesos/siembra-servicios.js';
import { SondeoCsv } from '../../src/ingesta/procesos/sondeo-csv.js';
import { ValidacionProceso } from '../../src/ingesta/procesos/validacion-proceso.js';
import { cargasArchivo, politicaFuentes } from './proveedores-etl.js';

/** Arma los servicios de catálogo a mano, sin Nest, contra el cliente y la cola indicados. */
export function crearProcesos(prisma: PrismaService, queue: Queue) {
  const cola = new ColaProcesos(queue);
  const validacion = new ValidacionProceso(politicaFuentes);
  const registro = new EjecucionesRepository(prisma);
  const recorrido = new RecuperacionEjecuciones(registro);
  const servicios = new ServiciosRepository(prisma);
  const programacion = new ProgramacionProcesos(servicios, cola);
  const ejecucion = new EjecucionProcesos(
    new SolicitudesCatalogoRepository(prisma, servicios, registro),
    cola,
    validacion,
    cargasArchivo,
  );
  return new ProcesosService(
    new ConfiguracionProcesos(
      servicios,
      validacion,
      programacion,
      new SondeoCsv(politicaFuentes),
    ),
    ejecucion,
    new HistorialProcesos(
      registro,
      new HistorialEjecucionesRepository(prisma),
      servicios,
    ),
    new MantenimientoProcesos(
      new SiembraServicios(servicios, new RegistroEjecutores()),
      cola,
      programacion,
      new RecuperacionProcesos(servicios, cola, recorrido, ejecucion),
    ),
  );
}
