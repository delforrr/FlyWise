import { bloquear } from '../../infraestructura/postgres/bloqueo-transaccional.js';
import { errorCatalogo } from './errores-catalogo.js';
import type {
  Database,
  Transaction,
} from '../../infraestructura/postgres/db.js';
import { avisarCambio } from '../../infraestructura/cache/cambios-publicados.js';

export async function escribirCatalogo<T>(
  db: Database,
  trabajo: (tx: Transaction) => Promise<T>,
): Promise<T> {
  const resultado = await db
    .transaction(async (tx) => {
      // El mismo lock ordena las escrituras del ETL y de la administración del catálogo.
      await bloquear(tx, 'catalogo');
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
