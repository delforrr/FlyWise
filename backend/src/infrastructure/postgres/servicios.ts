import type { Proveedor } from '../../adapters/pipeline-configuration.js';
import type { Database, Transaction } from './db.js';
import { ahoraUtc } from './timestamp.js';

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

// Servicios de un único registro por producto: se crean al configurarlos desde la administración.
export const SERVICIO_ANAC_ID = '00000000-0000-4000-8000-000000000030';
export const SERVICIOS_EUROCONTROL = {
  network: '00000000-0000-4000-8000-000000000040',
  stakeholder: '00000000-0000-4000-8000-000000000041',
} as const;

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

/** Servicio BTS por defecto: atribuye las cargas manuales y guarda la cobertura publicada. */
export const SERVICIO_BTS_ID = '00000000-0000-4000-8000-000000000050';
