import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { VuelosRepository } from './infraestructura/vuelos.repository.js';
import type { Transaction } from '../../infraestructura/postgres/db.js';
import {
  validarOperacion,
  type ObservacionVuelo,
} from '../dominio/operacion.js';

@Injectable()
export class VuelosService {
  constructor(private readonly repository: VuelosRepository) {}

  // The caller may pass its publication transaction so a complete coverage becomes visible together.
  async importarLote(
    observaciones: ObservacionVuelo[],
    ejecucionId: string,
    transaccion?: Transaction,
  ) {
    if (observaciones.length > 5000)
      throw new BadRequestException(
        'El lote no puede superar 5000 operaciones',
      );
    const identidades = new Set<string>();
    for (const observacion of observaciones) {
      this.validar(observacion);
      const clave = observacion.idRegistroFuente.trim();
      if (!clave)
        throw new BadRequestException('Identidad de fuente requerida');
      if (identidades.has(clave))
        throw new ConflictException(
          'Identidad de operación duplicada dentro del lote',
        );
      identidades.add(clave);
    }
    return this.repository.guardarLote(observaciones, ejecucionId, transaccion);
  }

  private validar(datos: Parameters<typeof validarOperacion>[0]) {
    try {
      return validarOperacion(datos);
    } catch (error) {
      if (error instanceof RangeError)
        throw new BadRequestException(error.message);
      throw error;
    }
  }
}
