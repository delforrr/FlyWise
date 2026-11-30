import { bloquearRecurso } from '../infrastructure/postgres/bloqueo-transaccional.js';
import { errorCatalogo } from './catalog-error.js';
import type { Database, Transaction } from '../infrastructure/postgres/db.js';
import { avisarCambio } from '../infrastructure/cache/cambios-publicados.js';

// The same PostgreSQL transaction lock orders ETL and administrative catalog writes.
async function bloquearCatalogo(tx: Transaction) {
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
