import { bloquearRecurso } from '../../prisma/bloqueo-transaccional.js';
import { ConflictException } from '@nestjs/common';
import type { Transaction } from '../../prisma/db.js';
import {
  coincideProgramacion,
  registrarDisparo,
  registrarOmision,
  type DisparoServicio,
} from './programacion-servicio.js';

async function ingestaActiva(tx: Transaction) {
  // El lock serializa la admisión. La fila activa reserva el cupo tras el commit.
  await bloquearRecurso(tx, 'admisiones');
  return tx.orm.public.EjecucionEtl.where((fila) =>
    fila.fuente.in(['OAG', 'BTS']),
  )
    .where((fila) => fila.estado.in(['pending', 'running']))
    .orderBy((fila) => fila.id.asc())
    .first();
}

export async function exigirIngestaDisponible(tx: Transaction) {
  const activa = await ingestaActiva(tx);
  if (activa) {
    throw new ConflictException({
      error: 'Conflict',
      message: 'Ya hay una ingesta de operaciones activa',
      ejecucionId: activa.id,
    });
  }
}

export type ServicioAdmitido = {
  id: string;
  actualizadoEn: string;
  disparo?: DisparoServicio;
};

export async function admitirDisparo(
  tx: Transaction,
  servicio: ServicioAdmitido & { disparo: DisparoServicio },
  periodo: string,
  soloOmitir = false,
) {
  const activa = await ingestaActiva(tx);
  const fila = await exigirServicioDisponible(tx, servicio);
  if (!coincideProgramacion(fila, servicio.disparo)) return false;
  if (soloOmitir && !activa) return true;
  const nuevo = await registrarDisparo(
    tx,
    servicio.id,
    servicio.disparo.id,
    periodo,
    activa?.id,
  );
  if (!nuevo) return false;
  if (activa)
    registrarOmision(servicio.disparo.id, servicio.id, periodo, activa.id);
  return !activa;
}

export async function admitirDisparoBtsLegado(
  tx: Transaction,
  disparo: Omit<DisparoServicio, 'revision'>,
  periodo: string,
  configurado: string,
) {
  const activa = await ingestaActiva(tx);
  const actual = await tx.orm.public.ConfiguracionBts.first({ id: true });
  if (
    !actual ||
    actual.pausado ||
    disparo.expresionCron !== actual.expresionCron ||
    configurado !== actual.periodo
  )
    return false;
  const nuevo = await registrarDisparo(
    tx,
    null,
    disparo.id,
    periodo,
    activa?.id,
  );
  if (!nuevo) return false;
  if (activa) registrarOmision(disparo.id, 'BTS', periodo, activa.id);
  return !activa;
}

export async function exigirServicioDisponible(
  tx: Transaction,
  { id, actualizadoEn }: ServicioAdmitido,
) {
  const servicio = await tx.orm.public.ProcesoEtl.where({
    id,
    actualizadoEn,
    archivadoEn: null,
    pausado: false,
  })
    .select('id', 'actualizadoEn', 'configuracionProgramacion')
    .forUpdate()
    .first();
  if (!servicio)
    throw new ConflictException(
      'El servicio cambió. Volvé a cargar su configuración.',
    );
  return servicio;
}
