import { PopularidadRutasRepository } from '../../src/catalogo/rutas/popularidad-rutas.repository.js';
import { ExploracionRutas } from '../../src/catalogo/rutas/exploracion-rutas.js';
import { ExploracionRutasRepository } from '../../src/catalogo/rutas/exploracion-rutas.repository.js';
import { RutasAdminRepository } from '../../src/catalogo/rutas/rutas-admin.repository.js';
import { RutasService } from '../../src/catalogo/rutas/rutas.service.js';
import type { PrismaService } from '../../src/infraestructura/postgres/prisma.service.js';

/** Arma RutasService con sus repositorios reales sobre la conexión indicada. */
export function crearRutasService(prisma: PrismaService) {
  return new RutasService(
    new ExploracionRutas(
      new ExploracionRutasRepository(prisma),
      new PopularidadRutasRepository(prisma),
    ),
    new RutasAdminRepository(prisma),
  );
}
