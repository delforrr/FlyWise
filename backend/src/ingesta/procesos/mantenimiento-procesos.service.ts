import { Injectable } from '@nestjs/common';
import { ColaProcesos } from './cola-procesos.js';
import { ProgramacionProcesos } from './programacion-procesos.service.js';
import { RecuperacionProcesos } from './recuperacion-procesos.service.js';
import { SiembraServicios } from './siembra-servicios.js';

/** Arranque y recuperación periódica: siembra servicios, programa crons y reconcilia ejecuciones. */
@Injectable()
export class MantenimientoProcesos {
  constructor(
    private readonly siembra: SiembraServicios,
    private readonly cola: ColaProcesos,
    private readonly programacion: ProgramacionProcesos,
    private readonly recuperacion: RecuperacionProcesos,
  ) {}

  async iniciar() {
    await this.siembra.sembrar();
    await this.cola.programar();
    await this.recuperar();
  }

  async recuperar() {
    await this.programacion.reconciliarTodas();
    await this.recuperacion.reconciliarFallidas();
  }
}
