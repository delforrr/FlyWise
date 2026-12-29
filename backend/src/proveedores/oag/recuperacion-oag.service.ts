import { ejecutaWorker } from '../../config/rol.js';
import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import type { Ejecucion } from '../../ingesta/ejecuciones/ejecuciones.repository.js';
import {
  reconciliarIngesta,
  RecuperacionEjecuciones,
} from '../../ingesta/ejecuciones/recuperacion.js';
import { INTENTOS_OAG } from './cola-oag.js';
import { ColaOag } from './cola-oag.service.js';
import { PublicacionOagRepository } from './infraestructura/publicacion-oag.repository.js';
import { ServiciosOagRepository } from './infraestructura/servicios-oag.repository.js';

/** Retoma las ejecuciones OAG que quedaron a medias y publica las que están listas. */
@Injectable()
export class RecuperacionOag implements OnModuleInit {
  private readonly logger = new Logger(RecuperacionOag.name);

  constructor(
    private readonly servicios: ServiciosOagRepository,
    private readonly cola: ColaOag,
    private readonly recorrido: RecuperacionEjecuciones,
    private readonly publicacion: PublicacionOagRepository,
  ) {}

  async onModuleInit() {
    // Siembra, programadores y recuperación son del worker: la API solo encola.
    if (!ejecutaWorker()) return;
    await this.cola.programar();
    await this.recuperar();
  }

  async recuperar() {
    await this.recorrido.recorrer(
      await this.servicios.idsServicios(),
      ['pending', 'running', 'ready'],
      (ejecucion) => this.reconciliar(ejecucion),
    );
  }

  private reconciliar(ejecucion: Ejecucion) {
    const { id, intento } = ejecucion;
    if (ejecucion.estado === 'ready')
      return this.recorrido.promover({
        ejecucion,
        fuente: 'OAG',
        logger: this.logger,
        publicar: () => this.publicacion.publicar(id, intento),
      });
    return reconciliarIngesta({
      cola: this.cola.queue,
      ejecucion,
      intentosMaximos: INTENTOS_OAG,
      encolar: (intentos) => this.cola.encolar(id, intentos),
      abandonar: () =>
        this.recorrido.cerrarSinProcesar(
          ejecucion,
          ['pending', 'running'],
          'OAG se interrumpió. Podés reintentar la ejecución.',
        ),
    });
  }
}
