import { bloquear } from '../../infraestructura/postgres/bloqueo-transaccional.js';
import { ConflictException } from '@nestjs/common';
import type { Transaction } from '../../infraestructura/postgres/db.js';
import { serviciosDe } from './servicios.js';
import {
  coincideProgramacion,
  disparoNuevo,
  registrarOmision,
  type DisparoServicio,
} from './programacion-servicio.js';

async function ingestaActiva(tx: Transaction) {
  // El lock serializa la admisión. La fila activa reserva el cupo tras el commit.
  await bloquear(tx, 'admisiones');
  const servicios = await serviciosDe(tx, 'OAG', 'BTS', 'ANAC_BRASIL');
  return tx.orm.public.Ejecucion.where((fila) => fila.servicioId.in(servicios))
    .where((fila) => fila.estado.in(['pending', 'running', 'ready']))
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

/** Admite un disparo de cron; si otra ingesta ocupa el cupo, lo registra como omitido. */
export async function admitirDisparo(
  tx: Transaction,
  servicio: ServicioAdmitido & { disparo: DisparoServicio },
  periodo: string,
) {
  const activa = await ingestaActiva(tx);
  const fila = await exigirServicioDisponible(tx, servicio);
  if (!coincideProgramacion(fila, servicio.disparo)) return false;
  if (!(await disparoNuevo(tx, servicio.disparo.id))) return false;
  if (!activa) return true;
  await registrarOmision(tx, {
    servicioId: servicio.id,
    claveDisparo: servicio.disparo.id,
    periodo,
    ejecucionBloqueanteId: activa.id,
  });
  return false;
}

export async function exigirServicioDisponible(
  tx: Transaction,
  { id, actualizadoEn }: ServicioAdmitido,
) {
  const servicio = await tx.orm.public.Servicio.where({
    id,
    actualizadoEn,
    archivadoEn: null,
    pausado: false,
  })
    .select('id', 'actualizadoEn', 'expresionCron', 'zonaHoraria')
    .forUpdate()
    .first();
  if (!servicio)
    throw new ConflictException(
      'El servicio cambió. Volvé a cargar su configuración.',
    );
  return servicio;
}
