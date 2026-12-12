import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';
import type { ConsultaTramosDto } from '../../../operaciones/otp/dto/consulta-tramos.dto.js';
import { consultarTramosDeFuente } from '../../../operaciones/otp/infraestructura/tramos-fuente.repository.js';
import { PROVEEDOR_ANAC_BRASIL } from '../anac-brasil.constants.js';

@Injectable()
export class TramosAnacBrasilRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Métricas de ANAC Brasil del mes o año por tramo y aerolínea. */
  tramos(consulta: ConsultaTramosDto) {
    return consultarTramosDeFuente(
      this.prisma,
      consulta,
      PROVEEDOR_ANAC_BRASIL,
    );
  }
}
