import { ConfigService } from '@nestjs/config';
import type { Queue } from 'bullmq';
import type { PrismaService } from '../../src/infraestructura/postgres/prisma.service.js';
import type { TrabajoOag } from '../../src/proveedores/oag/cola-oag.js';
import { ColaOag } from '../../src/proveedores/oag/cola-oag.service.js';
import { CatalogoOagRepository } from '../../src/proveedores/oag/infraestructura/catalogo-oag.repository.js';
import { ServiciosOagRepository } from '../../src/proveedores/oag/infraestructura/servicios-oag.repository.js';
import { SolicitudesOagRepository } from '../../src/proveedores/oag/infraestructura/solicitudes-oag.repository.js';
import { OagService } from '../../src/proveedores/oag/oag.service.js';
import { ResolverAlcanceOag } from '../../src/proveedores/oag/resolver-alcance-oag.js';

/** Arma a mano, sin Nest, los pedidos de carga de OAG. */
export function crearOag(prisma: PrismaService, queue: Queue<TrabajoOag>) {
  return new OagService(
    new SolicitudesOagRepository(prisma, new ServiciosOagRepository(prisma)),
    new ColaOag(queue),
    new ResolverAlcanceOag(new CatalogoOagRepository(prisma)),
    new ConfigService(),
  );
}
