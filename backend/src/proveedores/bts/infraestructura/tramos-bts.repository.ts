import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';
import type { ConsultaTramosDto } from '../../../operaciones/otp/dto/consulta-tramos.dto.js';
import { consultarTramosDeFuente } from '../../../operaciones/otp/infraestructura/tramos-fuente.repository.js';

@Injectable()
export class TramosBtsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Métricas BTS del mes o año por tramo y aerolínea. */
  tramos(consulta: ConsultaTramosDto) {
    return consultarTramosDeFuente(this.prisma, consulta, 'BTS');
  }
}
