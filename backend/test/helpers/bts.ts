import type { Queue } from 'bullmq';
import { CicloEjecucion } from '../../src/ingesta/aplicacion/ciclo-ejecucion.js';
import { EjecucionesRepository } from '../../src/ingesta/ejecuciones/ejecuciones.repository.js';
import { RecuperacionEjecuciones } from '../../src/ingesta/ejecuciones/recuperacion.js';
import type { PrismaService } from '../../src/infraestructura/postgres/prisma.service.js';
import { VuelosRepository } from '../../src/operaciones/vuelos/infraestructura/vuelos.repository.js';
import { VuelosService } from '../../src/operaciones/vuelos/vuelos.service.js';
import { AdaptadorBts } from '../../src/proveedores/bts/adaptador/adaptador-bts.js';
import { BtsService } from '../../src/proveedores/bts/bts.service.js';
import { ColaBts } from '../../src/proveedores/bts/cola-bts.js';
import { ConsultasBts } from '../../src/proveedores/bts/consultas-bts.service.js';
import { EjecucionesBts } from '../../src/proveedores/bts/ejecuciones-bts.service.js';
import { ImportarMesBts } from '../../src/proveedores/bts/importar-mes-bts.service.js';
import { EjecucionesBtsRepository } from '../../src/proveedores/bts/infraestructura/ejecuciones-bts.repository.js';
import { IdentidadesBtsRepository } from '../../src/proveedores/bts/infraestructura/identidades-bts.repository.js';
import { TramosBtsRepository } from '../../src/proveedores/bts/infraestructura/tramos-bts.repository.js';
import { PreparacionBtsRepository } from '../../src/proveedores/bts/infraestructura/preparacion-bts.repository.js';
import { ProcesarBts } from '../../src/proveedores/bts/procesar-bts.service.js';
import { RecuperacionBts } from '../../src/proveedores/bts/recuperacion-bts.service.js';

/** Arma BTS a mano, sin Nest, contra el cliente y la cola indicados. */
export function crearBts(prisma: PrismaService, queue: Queue) {
  const registro = new EjecucionesRepository(prisma);
  const cola = new ColaBts(queue);
  const ejecuciones = new EjecucionesBtsRepository(prisma, registro);
  const identidades = new IdentidadesBtsRepository(prisma);
  const solicitudes = new EjecucionesBts(cola, registro, ejecuciones);
  const preparacion = new PreparacionBtsRepository(
    prisma,
    new VuelosService(new VuelosRepository(prisma)),
  );
  const mes = new ImportarMesBts(
    new AdaptadorBts(),
    registro,
    identidades,
    preparacion,
  );
  return new BtsService(
    solicitudes,
    new RecuperacionBts(
      cola,
      registro,
      new RecuperacionEjecuciones(registro),
      ejecuciones,
    ),
    new ConsultasBts(identidades, ejecuciones, new TramosBtsRepository(prisma)),
    new ProcesarBts(
      solicitudes,
      new CicloEjecucion(registro),
      mes,
      preparacion,
    ),
  );
}
