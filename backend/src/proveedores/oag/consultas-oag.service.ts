import { Injectable } from '@nestjs/common';
import type { ConsultaTramosDto } from '../../operaciones/otp/dto/consulta-tramos.dto.js';
import { ConsultasOagRepository } from './infraestructura/consultas-oag.repository.js';
import { ListadoOag } from './listado-oag.service.js';

/** Lecturas de administración: cargas, puntualidad por tramo y códigos sin reconocer. */
@Injectable()
export class ConsultasOag {
  constructor(
    private readonly repository: ConsultasOagRepository,
    private readonly listado: ListadoOag,
  ) {}

  ejecuciones() {
    return this.listado.listar();
  }

  puntualidad(consulta: ConsultaTramosDto) {
    return this.repository.puntualidad(consulta);
  }

  /** Códigos de aerolínea que descartó la última carga completada. */
  async sinReconocer() {
    const carga = (await this.listado.listar()).find(
      (c) => c.estado === 'completed',
    );
    return carga ? this.repository.sinReconocer(carga.id) : [];
  }
}
