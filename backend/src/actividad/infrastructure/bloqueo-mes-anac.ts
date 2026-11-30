import type { Transaction } from '../../infrastructure/postgres/db.js';

/** Serializa la publicación de un mes ANAC sin bloquear otros períodos. */
export async function bloquearMesAnac(tx: Transaction, periodo: string) {
  const recurso = `anac:${periodo}`;
  // El upsert adquiere el lock incluso en la primera publicación del mes.
  await tx.orm.public.BloqueoTransaccional.upsert({
    create: { recurso },
    update: { recurso },
  });
}
