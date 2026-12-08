import { Inject, Injectable, Logger } from '@nestjs/common';
import { mesCalendarioAnterior } from '../../operaciones/dominio/periodos.js';
import {
  ultimoPeriodoPublicadoBts,
  type ConsultaPublicacionBts,
} from './publicacion-bts.js';

/** Cómo se pregunta a TranStats si un mes está publicado; las pruebas lo reemplazan. */
export const CONSULTA_PUBLICACION_BTS = Symbol('CONSULTA_PUBLICACION_BTS');

/** Qué mes ya publicó BTS: lo usan la carga manual (por defecto) y el disparo programado. */
@Injectable()
export class PublicacionBts {
  private readonly logger = new Logger(PublicacionBts.name);

  constructor(
    @Inject(CONSULTA_PUBLICACION_BTS)
    private readonly consultar: ConsultaPublicacionBts,
  ) {}

  /**
   * Último mes publicado hasta el último mes cerrado en la zona; null si no se encontró
   * o TranStats no respondió: quien llama decide el mes por defecto, sin bloquear otras cargas.
   */
  async ultimoPeriodo(zonaHoraria = 'UTC') {
    try {
      return await ultimoPeriodoPublicadoBts(
        mesCalendarioAnterior(zonaHoraria),
        this.consultar,
      );
    } catch (error) {
      this.logger.warn(
        `No se pudo consultar el último mes publicado por BTS: ${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    }
  }
}
