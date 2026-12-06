import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';

/** Aeropuertos activos del catálogo, para resolver los tramos a códigos OAG. */
@Injectable()
export class CatalogoOagRepository {
  constructor(private readonly prisma: PrismaService) {}

  buscarAeropuertoActivo(id: string) {
    return this.prisma.models.Aeropuerto.first({ id, archivadoEn: null });
  }

  /** Hasta dos aeropuertos activos con el código: basta para saber si es inequívoco. */
  aeropuertosActivosPorCodigo(campo: 'iata' | 'icao', codigo: string) {
    return this.prisma.models.Aeropuerto.where({
      [campo]: codigo,
      archivadoEn: null,
    })
      .limit(2)
      .all();
  }
}
