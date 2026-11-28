import { bloquearRecurso } from '../../prisma/bloqueo-transaccional.js';
import type { Transaction } from '../../prisma/db.js';

export const PROCESO_OAG_ID = '00000000-0000-4000-8000-000000000020';

export function expresionCronOag(programacion: unknown) {
  return (
    (programacion as { expresionCron?: string } | null)?.expresionCron ?? ''
  );
}

export function bloquearConfiguracionCron(tx: Transaction) {
  return bloquearRecurso(tx, 'admisiones');
}
