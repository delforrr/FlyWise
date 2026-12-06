import { Injectable } from '@nestjs/common';
import { RegistroEjecutores } from './registro-ejecutores.js';
import { ServiciosRepository } from './servicios.repository.js';

/** Siembra los servicios de sistema que cada proveedor registró; no pisa lo que el administrador cambió. */
@Injectable()
export class SiembraServicios {
  constructor(
    private readonly servicios: ServiciosRepository,
    private readonly ejecutores: RegistroEjecutores,
  ) {}

  sembrar() {
    return this.servicios.sembrar([...this.ejecutores.serviciosSistema()]);
  }
}
