import { Injectable, Logger } from '@nestjs/common';
import { causaDe } from '../../ingesta/aplicacion/causa-fallo.js';
import { UnrecoverableError, type Job } from 'bullmq';
import {
  CicloEjecucion,
  type Desenlace,
} from '../../ingesta/aplicacion/ciclo-ejecucion.js';
import type { Ejecucion } from '../../ingesta/ejecuciones/ejecuciones.repository.js';
import { PROCESO_OAG_ID } from '../../ingesta/servicios/servicios.constants.js';
import type { Transaction } from '../../infraestructura/postgres/db.js';
import { ahoraUtc } from '../../infraestructura/postgres/timestamp.js';
import {
  CredencialOagRechazada,
  FalloTransitorioOag,
  describirCausaOag,
} from './adaptador/flight-info.js';
import {
  alcanceDe,
  FalloOag,
  type ProgresoOag,
} from './aplicacion/alcance-oag.js';
import { CargarOag } from './aplicacion/cargar-oag.js';
import { INTENTOS_OAG, type TrabajoOag } from './cola-oag.js';
import { ServiciosOagRepository } from './infraestructura/servicios-oag.repository.js';

interface IntentoOag {
  trabajo: Job<TrabajoOag>;
  ejecucion: Ejecucion;
  intento: number;
  progreso: ProgresoOag;
}

/** Un intento de una ejecución OAG: lee las páginas, las guarda y deja la ejecución lista para publicar. */
@Injectable()
export class ProcesarOag {
  private readonly logger = new Logger(ProcesarOag.name);

  constructor(
    private readonly servicios: ServiciosOagRepository,
    private readonly carga: CargarOag,
    private readonly ciclo: CicloEjecucion<Transaction>,
  ) {}

  async importar(trabajo: Job<TrabajoOag>) {
    const id = trabajo.data.ejecucionId;
    const anterior = await this.servicios.buscarEjecucion(id);
    if (
      !anterior ||
      anterior.intento >= INTENTOS_OAG ||
      !['pending', 'running'].includes(anterior.estado)
    )
      return;
    const intento = anterior.intento + 1;
    const actual: IntentoOag = {
      trabajo,
      ejecucion: anterior,
      intento,
      progreso: { total: 0, descartadas: 0, paginas: 0 },
    };
    await this.ciclo.ejecutar(
      {
        ejecucionId: id,
        intento,
        desde: anterior,
        cambios: { iniciadoEn: anterior.iniciadoEn ?? ahoraUtc() },
      },
      {
        procesar: () => this.leerYGuardar(actual),
        publicar: () => undefined,
        desenlace: (error) => this.desenlaceDelIntento(actual, error),
      },
    );
  }

  private async leerYGuardar({
    trabajo,
    ejecucion,
    intento,
    progreso,
  }: IntentoOag) {
    const id = ejecucion.id;
    if (
      ejecucion.servicioId === PROCESO_OAG_ID &&
      (await this.servicios.servicioSistema()).pausado
    )
      throw new FalloOag('OAG pausado', { causa: 'INTERNO' });
    const alcance = alcanceDe(ejecucion.instantaneaConfiguracion);
    if (!alcance)
      throw new FalloOag('Falta el alcance del tramo', { causa: 'INTERNO' });

    const { avance, checkpoint } = trabajo.data;
    await this.carga.ejecutar({ id, intento }, alcance, progreso, {
      anterior:
        avance ??
        (checkpoint && {
          preparados: [],
          progreso: { ...progreso },
          pagina: checkpoint,
        }),
      guardar: (avance) => trabajo.updateData({ ejecucionId: id, avance }),
    });
  }

  /** Un fallo transitorio con intentos pendientes lo reintenta la cola; el resto falla la ejecución. */
  private async desenlaceDelIntento(
    { trabajo, ejecucion, intento, progreso }: IntentoOag,
    error: unknown,
  ): Promise<Desenlace<Transaction>> {
    const id = ejecucion.id;
    if (error instanceof FalloTransitorioOag) {
      // El mensaje público es genérico: la causa solo queda en el log.
      this.logger.warn(
        `OAG ${id}, intento ${intento}: ${error.message} [${describirCausaOag(error) || 'sin causa'}]`,
      );
      await trabajo.updateData({
        ...trabajo.data,
        reintentarDesde: error.reintentarDesde,
      });
      if (
        intento < INTENTOS_OAG &&
        trabajo.attemptsMade + 1 < (trabajo.opts.attempts ?? 1)
      )
        return { lanzar: error };
    }
    const mensaje =
      error instanceof FalloOag
        ? error.message
        : 'No se pudo publicar la ejecución OAG';
    this.logger.warn(`OAG ${id}, intento ${intento}: ${mensaje}`);
    // Sin credencial válida, el servicio se pausa; la reconciliación quita su cron.
    const pausarServicio =
      error instanceof CredencialOagRechazada
        ? ejecucion.servicioId
        : undefined;
    return {
      fallo: {
        ejecucionId: id,
        intento,
        desde: ['pending', 'running'],
        mensaje,
        cambios: {
          finalizadoEn: intento ? ahoraUtc() : null,
          filasTotales: progreso.total,
          filasDescartadas: progreso.descartadas,
          resultado: { causa: causaDe(error) },
        },
        despues: pausarServicio
          ? (tx) => this.servicios.pausar(tx, pausarServicio)
          : undefined,
      },
      lanzar: new UnrecoverableError(mensaje),
    };
  }
}
