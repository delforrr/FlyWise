import { Logger } from '@nestjs/common';
import { describirError } from './sanitizar.js';

/**
 * Sin este manejador Node imprime el error crudo (consulta y causa incluidas).
 * Se mantiene su comportamiento: el proceso termina con código 1.
 */
export function registrarFallosDeProceso() {
  const logger = new Logger('Arranque');
  process.on('uncaughtException', (error) => {
    logger.error(`Error no controlado: ${describirError(error)}`, error.stack);
    process.exit(1);
  });
}
