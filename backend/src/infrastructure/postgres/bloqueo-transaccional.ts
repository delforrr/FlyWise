import type { Transaction } from './db.js';

export async function bloquearRecurso(
  tx: Transaction,
  recurso: 'catalogo' | 'metricas' | 'admisiones' | 'bts',
) {
  await tx.orm.public.BloqueoTransaccional.where({ recurso })
    .forUpdate()
    .firstOrThrow();
}

/** Serializa los cambios que pueden dejar al sistema sin cuentas ADMIN. */
export async function bloquearAdministradores(tx: Transaction) {
  const recurso = 'usuarios:admin';
  await tx.orm.public.BloqueoTransaccional.upsert({
    create: { recurso },
    update: { recurso },
  });
}
