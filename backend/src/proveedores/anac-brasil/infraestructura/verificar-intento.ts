import { ConflictException } from '@nestjs/common';
import type { Transaction } from '../../../infraestructura/postgres/db.js';

/** Bloquea la ejecución y exige que el intento siga activo: otro lo habría reemplazado. */
export async function verificarIntentoVra(
  tx: Transaction,
  ejecucionId: string,
  intento: number,
) {
  const activa = await tx.orm.public.Ejecucion.where({
    id: ejecucionId,
    intento,
    estado: 'running',
  })
    .select('id')
    .forUpdate()
    .first();
  if (!activa)
    throw new ConflictException('La ejecución de ANAC Brasil cambió de estado');
}
