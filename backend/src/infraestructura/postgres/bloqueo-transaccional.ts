import type { Transaction } from './db.js';

/**
 * Mutex con nombre que dura hasta el fin de la transacción (`pg_advisory_xact_lock`).
 * Recursos en uso: `catalogo`, `metricas`, `admisiones`, `bts`, `usuarios:admin`
 * y `anac:<AAAA-MM>` (un mes ANAC sin bloquear los demás).
 */
export async function bloquear(tx: Transaction, recurso: string) {
  await tx.query(
    tx.raw
      .sql`SELECT 1 AS bloqueado FROM (SELECT pg_advisory_xact_lock(hashtext(${recurso}))) AS l`
      .returnsRow({ bloqueado: 'pg/int4@1' })
      .build(),
  );
}
