import { Injectable } from '@nestjs/common';
import { PrismaService } from '../postgres/prisma.service.js';

/** Sondeo de disponibilidad de la base de datos. */
@Injectable()
export class SaludRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Rechaza si la base no responde; la consulta es mínima y no depende de datos. */
  async comprobarBaseDatos(): Promise<void> {
    await this.prisma.models.Servicio.select('id').first();
  }
}
