import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';
import { consultarTramosDeFuente } from '../../../operaciones/otp/infraestructura/tramos-fuente.repository.js';
import type { ConsultaTramosDto } from '../../../operaciones/otp/dto/consulta-tramos.dto.js';
import { CAMPO_AEROLINEA } from './publicacion-oag.repository.js';

@Injectable()
export class ConsultasOagRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Métricas OAG del mes o año por tramo y aerolínea. */
  puntualidad(consulta: ConsultaTramosDto) {
    return consultarTramosDeFuente(this.prisma, consulta, 'OAG');
  }

  async sinReconocer(ejecucionId: string) {
    const muestras = await this.prisma.models.MuestraDescartada.where({
      ejecucionId,
      campo: CAMPO_AEROLINEA,
    }).all();
    return muestras
      .map(
        (m) =>
          JSON.parse(m.muestraOriginal) as { codigo: string; filas: number },
      )
      .sort((a, b) => b.filas - a.filas);
  }

  /** Resultado guardado de la ejecución: el informe por tramo al terminar de leer. */
  async resultado(ejecucionId: string) {
    const fila = await this.prisma.models.Ejecucion.select('resultado').first({
      id: ejecucionId,
    });
    return fila?.resultado ?? null;
  }
}
