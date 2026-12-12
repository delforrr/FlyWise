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
import { esPeriodo } from '../../operaciones/dominio/periodos.js';
import { INTENTOS_ANAC_BRASIL } from './anac-brasil.constants.js';
import { ColaAnacBrasil } from './cola-anac-brasil.js';
import { EjecucionesAnacBrasilRepository } from './infraestructura/ejecuciones-anac-brasil.repository.js';

/** Retoma las ejecuciones que quedaron a medias y publica las que están listas. */
@Injectable()
export class RecuperacionAnacBrasil {
  private readonly logger = new Logger(RecuperacionAnacBrasil.name);

  constructor(
    private readonly cola: ColaAnacBrasil,
    private readonly registro: EjecucionesRepository,
    private readonly recorrido: RecuperacionEjecuciones,
    private readonly ejecuciones: EjecucionesAnacBrasilRepository,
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
    const { id, intento, periodo } = ejecucion;
    if (!periodo || !esPeriodo(periodo))
      return this.recorrido.cerrarSinProcesar(
        ejecucion,
        [ejecucion.estado],
        'La ejecución no conserva su mes',
      );
    if (ejecucion.estado === 'ready')
      return promoverPendiente({
        ejecuciones: this.registro,
        ejecucion,
        fuente: 'ANAC Brasil',
        logger: this.logger,
        publicar: () => this.ejecuciones.publicar(id, intento, periodo),
      });
    return reconciliarIngesta({
      cola: this.cola.queue,
      ejecucion,
      intentosMaximos: INTENTOS_ANAC_BRASIL,
      encolar: (intentos) => this.cola.encolar(id, periodo, intentos),
      abandonar: () =>
        this.recorrido.cerrarSinProcesar(
          ejecucion,
          ['pending', 'running'],
          'BullMQ agotó los intentos de esta ejecución de ANAC Brasil',
        ),
    });
  }
}
