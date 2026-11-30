import { bloquearRecurso } from '../prisma/bloqueo-transaccional.js';
import { errorCatalogo } from '../prisma/catalog-error.js';
import type { Database, Transaction } from '../prisma/db.js';
import { avisarCambio } from '../cache/cambios-publicados.js';

// The same PostgreSQL transaction lock orders ETL and administrative catalog writes.
export async function bloquearCatalogo(tx: Transaction) {
  await bloquearRecurso(tx, 'catalogo');
}

export async function escribirCatalogo<T>(
  db: Database,
  trabajo: (tx: Transaction) => Promise<T>,
): Promise<T> {
  const resultado = await db
    .transaction(async (tx) => {
      await bloquearCatalogo(tx);
      return trabajo(tx);
    })
    .catch(errorCatalogo);
  // Tras el commit: las lecturas cacheadas del catálogo pasan a una generación nueva.
  await avisarCambio('catalogo');
  return resultado;
}

export function proteccionManual(
  cambios: object,
  solicitada: boolean | undefined,
  actual: boolean,
) {
  return Object.keys(cambios).length > 0 ? true : (solicitada ?? actual);
}
