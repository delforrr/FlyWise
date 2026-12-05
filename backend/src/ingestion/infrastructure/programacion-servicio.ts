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

/**
 * Un disparo de cron se procesa a lo sumo una vez: su clave queda en la ejecución
 * que originó (`clave_disparo` es única), sea una carga real o una omisión.
 */
export async function disparoNuevo(tx: Transaction, claveDisparo: string) {
  return !(await tx.orm.public.Ejecucion.first({ claveDisparo }));
}

/** Deja constancia de un disparo que no se ejecutó porque otra ingesta ocupaba el cupo. */
export async function registrarOmision(
  tx: Transaction,
  servicioId: string,
  claveDisparo: string,
  periodo: string,
  ejecucionBloqueanteId: string,
) {
  await tx.orm.public.Ejecucion.createAndCount(
    [
      {
        servicioId,
        claveDisparo,
        periodo,
        estado: 'omitted',
        ejecucionBloqueanteId,
      },
    ],
    { onConflict: 'skip' },
  );
  logger.warn({
    motivo: 'cupo_ocupado',
    disparo: claveDisparo,
    servicio: servicioId,
    periodo,
    ejecucionActivaId: ejecucionBloqueanteId,
  });
}

export function coincideProgramacion(
  fila: { actualizadoEn: string; expresionCron: string; zonaHoraria: string },
  disparo: DisparoServicio,
) {
  return (
    fila.actualizadoEn === disparo.revision &&
    fila.expresionCron === disparo.expresionCron &&
    fila.zonaHoraria === disparo.zonaHoraria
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
