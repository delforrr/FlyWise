import type { Proveedor } from '../aplicacion/configuracion-proceso.js';
import type {
  Database,
  Transaction,
} from '../../infraestructura/postgres/db.js';
import { ahoraUtc } from '../../infraestructura/postgres/timestamp.js';

/** Ids de los servicios de un proveedor: las ejecuciones se filtran por servicio, no por un texto de fuente. */
export async function serviciosDe(
  db: Database | Transaction,
  ...proveedores: Proveedor[]
) {
  const filas = await db.orm.public.Servicio.where((servicio) =>
    servicio.proveedor.in(proveedores),
  )
    .select('id')
    .all();
  return filas.map(({ id }) => id);
}

/**
 * Apunta la publicación vigente de un servicio (y período, si lo tiene) a una ejecución.
 * Quien llama serializa por servicio y período: la unicidad (servicio, período) lo respalda.
 */
export async function publicarEjecucion(
  tx: Transaction,
  servicioId: string,
  periodo: string | null,
  ejecucionId: string,
) {
  const publicadoEn = ahoraUtc();
  const actual = await tx.orm.public.Publicacion.where({
    servicioId,
    periodo,
  }).update({ ejecucionId, publicadoEn });
  if (!actual)
    await tx.orm.public.Publicacion.create({
      servicioId,
      periodo,
      ejecucionId,
      publicadoEn,
    });
}
