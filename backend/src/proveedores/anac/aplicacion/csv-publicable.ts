import { ErrorIngesta } from '../../../ingesta/aplicacion/causa-fallo.js';
import { diasDelMes } from '../../../operaciones/dominio/periodos.js';

/** Rechaza una lectura incompleta para conservar la publicación anterior. */
export function exigirCsvPublicable(
  lectura: { encabezadosValidos: boolean; diasObservados: number },
  { processed, discarded }: { processed: number; discarded: number },
  periodo: string,
) {
  if (discarded)
    throw new ErrorIngesta(
      'DESCARTES',
      'ANAC contiene filas rechazadas: se conserva la publicación anterior',
    );
  if (!lectura.encabezadosValidos)
    throw new ErrorIngesta('FORMATO_INVALIDO', 'Cabecera ANAC incompatible');
  if (!processed)
    throw new ErrorIngesta(
      'NO_PUBLICADO',
      'El CSV ANAC no contiene movimientos para el mes seleccionado',
    );
  // shortcut: coverage requires a record each day; verify counts against a manifest if ANAC publishes one.
  if (lectura.diasObservados !== diasDelMes(periodo))
    throw new ErrorIngesta(
      'NO_PUBLICADO',
      'El CSV ANAC no abarca todo el mes seleccionado',
    );
}
