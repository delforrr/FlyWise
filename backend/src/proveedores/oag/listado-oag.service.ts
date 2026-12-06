import { Injectable } from '@nestjs/common';
import { EjecucionesRepository } from '../../ingesta/ejecuciones/ejecuciones.repository.js';
import { alcanceDe } from './aplicacion/alcance-oag.js';
import { ServiciosOagRepository } from './infraestructura/servicios-oag.repository.js';

/** Ejecuciones OAG recientes con el alcance con el que se pidieron. */
@Injectable()
export class ListadoOag {
  constructor(
    private readonly servicios: ServiciosOagRepository,
    private readonly registro: EjecucionesRepository,
  ) {}

  async listar() {
    const rows = await this.registro.recientes(
      await this.servicios.idsServicios(),
    );
    return rows.map((row) => ({
      ...row,
      ...alcanceDe(row.instantaneaConfiguracion),
    }));
  }
}
