import { ConfigService } from '@nestjs/config';
import type { Queue } from 'bullmq';
import { CicloEjecucion } from '../../src/ingesta/aplicacion/ciclo-ejecucion.js';
import { EjecucionesRepository } from '../../src/ingesta/ejecuciones/ejecuciones.repository.js';
import { RecuperacionEjecuciones } from '../../src/ingesta/ejecuciones/recuperacion.js';
import type { RedisService } from '../../src/infraestructura/redis/redis.service.js';
import type { PrismaService } from '../../src/infraestructura/postgres/prisma.service.js';
import { AdaptadorOag } from '../../src/proveedores/oag/adaptador/adaptador-oag.js';
import { CargarOag } from '../../src/proveedores/oag/aplicacion/cargar-oag.js';
import type { TrabajoOag } from '../../src/proveedores/oag/cola-oag.js';
import { ColaOag } from '../../src/proveedores/oag/cola-oag.service.js';
import { CatalogoOagRepository } from '../../src/proveedores/oag/infraestructura/catalogo-oag.repository.js';
import { ServiciosOagRepository } from '../../src/proveedores/oag/infraestructura/servicios-oag.repository.js';
import { SolicitudesOagRepository } from '../../src/proveedores/oag/infraestructura/solicitudes-oag.repository.js';
import { PublicacionOagRepository } from '../../src/proveedores/oag/infraestructura/publicacion-oag.repository.js';
import { ListadoOag } from '../../src/proveedores/oag/listado-oag.service.js';
import { OagService } from '../../src/proveedores/oag/oag.service.js';
import { ProcesarOag } from '../../src/proveedores/oag/procesar-oag.service.js';
import { ReanudacionOagService } from '../../src/proveedores/oag/reanudacion-oag.service.js';
import { RecuperacionOag } from '../../src/proveedores/oag/recuperacion-oag.service.js';
import { ResolverAlcanceOag } from '../../src/proveedores/oag/resolver-alcance-oag.js';
import { SolicitudesOag } from '../../src/proveedores/oag/solicitudes-oag.service.js';

/** Arma OAG a mano, sin Nest, con la credencial sintética de la prueba. */
export function crearOag(prisma: PrismaService, queue: Queue<TrabajoOag>) {
  const registro = new EjecucionesRepository(prisma);
  const cola = new ColaOag(queue);
  const publicacion = new PublicacionOagRepository(prisma, registro);
  const servicios = new ServiciosOagRepository(prisma);
  return new OagService(
    new SolicitudesOag(
      new SolicitudesOagRepository(prisma, servicios),
      cola,
      new ResolverAlcanceOag(new CatalogoOagRepository(prisma)),
      new ConfigService(),
    ),
    new RecuperacionOag(
      servicios,
      cola,
      new RecuperacionEjecuciones(registro),
      publicacion,
    ),
    new ProcesarOag(
      servicios,
      new CargarOag(
        new AdaptadorOag(() => process.env.OAG_SUBSCRIPTION_KEY),
        publicacion,
      ),
      new CicloEjecucion(registro),
      new ReanudacionOagService(
        cola,
        new SolicitudesOagRepository(prisma, servicios),
        // Ninguna prueba que usa este armado pide detener una carga.
        {
          getClient: () => ({ get: () => Promise.resolve(null) }),
        } as unknown as RedisService,
      ),
    ),
    new ListadoOag(servicios, registro),
  );
}
