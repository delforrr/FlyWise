import { BadRequestException, Logger } from '@nestjs/common';
import { defaultRepeatStrategy } from 'bullmq';
import type { Transaction } from '../../infrastructure/postgres/db.js';

export type ProgramacionServicio = {
  expresionCron?: string;
  zonaHoraria?: string;
};

export type DisparoServicio = Required<ProgramacionServicio> & {
  id: string;
  revision: string;
};

export class DisparoOmitido extends Error {}

const logger = new Logger('ProgramacionEtl');

export function registrarOmision(
  disparo: DisparoServicio['id'],
  servicio: string,
  periodo: string,
  ejecucionActivaId: string,
) {
  logger.warn({
    motivo: 'cupo_ocupado',
    disparo,
    servicio,
    periodo,
    ejecucionActivaId,
  });
}

export function coincideProgramacion(
  fila: { actualizadoEn: string; configuracionProgramacion: unknown },
  disparo: DisparoServicio,
) {
  const plan = fila.configuracionProgramacion as ProgramacionServicio | null;
  return (
    fila.actualizadoEn === disparo.revision &&
    plan?.expresionCron === disparo.expresionCron &&
    (plan?.zonaHoraria ?? 'UTC') === disparo.zonaHoraria
  );
}

export function validarProgramacion({
  expresionCron,
  zonaHoraria = 'UTC',
}: ProgramacionServicio) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zonaHoraria });
    if (expresionCron)
      defaultRepeatStrategy(Date.now(), {
        pattern: expresionCron,
        tz: zonaHoraria,
      });
  } catch {
    throw new BadRequestException('Expresión cron o zona horaria inválida');
  }
}

export function mesCalendarioAnterior(zonaHoraria: string, ahora = new Date()) {
  return mesesCerrados(zonaHoraria, 1, ahora)[0];
}

export function mesesCerrados(
  zonaHoraria: string,
  cantidad: number,
  ahora = new Date(),
) {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: zonaHoraria,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(ahora);
  const anio = Number(partes.find(({ type }) => type === 'year')?.value);
  const mes = Number(partes.find(({ type }) => type === 'month')?.value);
  return Array.from({ length: cantidad }, (_, indice) =>
    new Date(Date.UTC(anio, mes - 2 - indice, 1)).toISOString().slice(0, 7),
  );
}

export async function registrarDisparo(
  tx: Transaction,
  procesoId: string | null,
  id: string,
  periodo: string,
  ejecucionActivaId?: string,
) {
  return tx.orm.public.DisparoEtl.createAndCount(
    [{ id, procesoId, periodo, ejecucionActivaId }],
    { onConflict: 'skip' },
  );
}
