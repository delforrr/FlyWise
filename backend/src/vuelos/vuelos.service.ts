import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { guardarObservaciones } from './observaciones.store.js';
import { PrismaService } from '../infrastructure/postgres/prisma.service.js';
import type { Transaction } from '../infrastructure/postgres/db.js';
import {
  validarOperacion,
  type ObservacionVuelo,
} from '../entities/vuelos/domain/operacion.js';

@Injectable()
export class VuelosService {
  constructor(private readonly prisma: PrismaService) {}

  // The caller may pass its publication transaction so a complete coverage becomes visible together.
  async importarLote(
    observaciones: ObservacionVuelo[],
    ejecucionEtlId: string,
    transaccion?: Transaction,
  ) {
    if (observaciones.length > 5000)
      throw new BadRequestException(
        'El lote no puede superar 5000 operaciones',
      );
    const identidades = new Set<string>();
    for (const observacion of observaciones) {
      this.validar(observacion);
      if (!observacion.fuente.trim() || !observacion.idRegistroFuente.trim())
        throw new BadRequestException('Identidad de fuente requerida');
      const clave = JSON.stringify([
        observacion.fuente,
        observacion.idRegistroFuente,
      ]);
      if (identidades.has(clave))
        throw new ConflictException(
          'Identidad de operación duplicada dentro del lote',
        );
      identidades.add(clave);
    }
    const importar = (tx: Transaction) =>
      guardarObservaciones(tx, observaciones, ejecucionEtlId);
    return transaccion
      ? importar(transaccion)
      : this.prisma.db.transaction(importar);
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
