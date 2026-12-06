import { Injectable, Logger } from '@nestjs/common';
import {
  EjecucionesRepository,
  type Ejecucion,
} from '../../ingesta/ejecuciones/ejecuciones.repository.js';
import {
  promoverPendiente,
  reconciliarIngesta,
  RecuperacionEjecuciones,
} from '../../ingesta/ejecuciones/recuperacion.js';
import { INTENTOS_BTS } from './bts.constants.js';
import { ColaBts } from './cola-bts.js';
import { EjecucionesBtsRepository } from './infraestructura/ejecuciones-bts.repository.js';
import { periodoDe } from './periodo-bts.js';

/** Retoma las ejecuciones BTS que quedaron a medias y publica las que están listas. */
@Injectable()
export class RecuperacionBts {
  private readonly logger = new Logger(RecuperacionBts.name);

  constructor(
    private readonly cola: ColaBts,
    private readonly registro: EjecucionesRepository,
    private readonly recorrido: RecuperacionEjecuciones,
    private readonly ejecuciones: EjecucionesBtsRepository,
  ) {}

  async iniciar() {
    await this.cola.programar();
    await this.recuperar();
  }

  async recuperar() {
    const servicios = await this.ejecuciones.idsServicios();
    await this.recorrido.recorrer(
      servicios,
      ['pending', 'running', 'ready'],
      (ejecucion) => this.reconciliar(ejecucion),
    );
  }

  private reconciliar(ejecucion: Ejecucion) {
    const { id, intento } = ejecucion;
    const periodo = periodoDe(ejecucion);
    if (!periodo)
      return this.recorrido.cerrarSinProcesar(
        ejecucion,
        [ejecucion.estado],
        'La ejecución BTS no conserva su mes',
      );
    if (ejecucion.estado === 'ready')
      return promoverPendiente({
        ejecuciones: this.registro,
        ejecucion,
        fuente: 'BTS',
        logger: this.logger,
        publicar: () => this.publicar(id, intento, periodo),
      });
    return reconciliarIngesta({
      cola: this.cola.queue,
      ejecucion,
      intentosMaximos: INTENTOS_BTS,
      encolar: (intentos) => this.cola.encolar(id, periodo, intentos),
      abandonar: () =>
        this.recorrido.cerrarSinProcesar(
          ejecucion,
          ['pending', 'running'],
          'BullMQ agotó los intentos de esta ejecución BTS',
        ),
    });
  }

  private publicar(id: string, intento: number, periodo: string) {
    return this.ejecuciones.publicar(id, intento, periodo);
  }
}
