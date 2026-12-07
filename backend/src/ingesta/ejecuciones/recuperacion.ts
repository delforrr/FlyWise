import { Injectable, type Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { ahoraUtc } from '../../infraestructura/postgres/timestamp.js';
import type { EstadoEjecucion } from '../aplicacion/ciclo-ejecucion.js';
import {
  EjecucionesRepository,
  PAGINA_EJECUCIONES,
  type Ejecucion,
} from './ejecuciones.repository.js';

/** Barrido paginado de las ejecuciones que quedaron sin terminar. */
@Injectable()
export class RecuperacionEjecuciones {
  constructor(private readonly ejecuciones: EjecucionesRepository) {}

  async recorrer(
    servicios: string[],
    estados: EstadoEjecucion[],
    atender: (ejecucion: Ejecucion) => Promise<unknown>,
  ) {
    let cursor = '';
    for (;;) {
      const pagina = await this.ejecuciones.pagina(servicios, estados, cursor);
      for (const ejecucion of pagina) await atender(ejecucion);
      if (pagina.length < PAGINA_EJECUCIONES) return;
      cursor = pagina[pagina.length - 1].id;
    }
  }

  /** Publica una ejecución lista; si falla, la deja anotada para el próximo barrido. */
  promover(publicacion: Omit<PublicacionPendiente, 'ejecuciones'>) {
    return promoverPendiente({
      ...publicacion,
      ejecuciones: this.ejecuciones,
    });
  }

  /** Cierra como fallida una ejecución que ya no tiene quien la procese. */
  cerrarSinProcesar(
    ejecucion: Ejecucion,
    desde: EstadoEjecucion[],
    mensaje: string,
  ) {
    return this.ejecuciones.fallar({
      ejecucionId: ejecucion.id,
      intento: ejecucion.intento,
      desde,
      mensaje,
      cambios: { finalizadoEn: ejecucion.iniciadoEn ? ahoraUtc() : null },
    });
  }
}

/** Reintenta en BullMQ un trabajo ya terminado o lo vuelve a crear si Redis lo perdió. */
export async function reanudarTrabajo(
  cola: Queue,
  id: string,
  encolar: () => Promise<unknown>,
) {
  const trabajo = await cola.getJob(id);
  const estado = await trabajo?.getState();
  if (trabajo && (estado === 'completed' || estado === 'failed')) {
    try {
      await trabajo.retry(estado, {
        resetAttemptsMade: true,
        resetAttemptsStarted: true,
      });
    } catch (error) {
      // Otro proceso pudo reintentarlo primero.
      if ((await trabajo.getState()) === estado) throw error;
    }
  } else if (estado === undefined || estado === 'unknown') {
    await encolar();
  }
}

interface IngestaPendiente {
  cola: Queue;
  ejecucion: Ejecucion;
  intentosMaximos: number;
  /** Vuelve a encolar con los intentos que le quedan. */
  encolar: (intentos: number) => Promise<unknown>;
  /** Cierra una ejecución que ya no tiene quien la procese. */
  abandonar: () => Promise<unknown>;
}

/** Reconcilia con la cola una ingesta `pending` o `running` que cuenta sus propios intentos. */
export async function reconciliarIngesta({
  cola,
  ejecucion,
  intentosMaximos,
  encolar,
  abandonar,
}: IngestaPendiente) {
  const trabajo = await cola.getJob(ejecucion.id);
  if (!trabajo && ejecucion.intento < intentosMaximos) {
    await encolar(intentosMaximos - ejecucion.intento);
    return;
  }
  const estado = await trabajo?.getState();
  if (!trabajo || estado === 'failed' || estado === 'completed')
    await abandonar();
}

interface PublicacionPendiente {
  ejecuciones: EjecucionesRepository;
  ejecucion: Ejecucion;
  fuente: string;
  logger: Logger;
  publicar: () => Promise<unknown>;
}

/** Promueve una ejecución `ready`; si falla, la deja anotada para el próximo barrido. */
export async function promoverPendiente({
  ejecuciones,
  ejecucion: { id, intento },
  fuente,
  logger,
  publicar,
}: PublicacionPendiente) {
  try {
    await publicar();
    logger.log(`${fuente} ${id}: publicación promovida`);
  } catch (error) {
    await ejecuciones.anotarPublicacionPendiente(
      id,
      intento,
      `${fuente}: publicación pendiente de reintento`,
    );
    logger.error(`${fuente} ${id}: falló la promoción`, error);
  }
}
