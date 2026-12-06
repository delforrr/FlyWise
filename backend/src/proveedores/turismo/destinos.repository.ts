import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infraestructura/postgres/prisma.service.js';

export interface AeropuertoDestino {
  id: string;
  iata: string;
  nombre: string;
  ciudad: string | null;
  pais: { nombre: string; codigoIso: string | null };
}

@Injectable()
export class DestinosRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Aeropuertos vigentes con ese IATA (más de uno indica un código ambiguo). */
  async porIata(iata: string): Promise<AeropuertoDestino[]> {
    const filas = await this.prisma.models.Aeropuerto.where({
      iata,
      archivadoEn: null,
    })
      .include('pais', (pais) => pais.select('codigoIso', 'nombre'))
      .limit(2)
      .all();
    return filas.map((a) => ({
      id: a.id,
      iata,
      nombre: a.nombre,
      ciudad: a.ciudad,
      pais: {
        nombre: a.pais?.nombre ?? '',
        codigoIso: a.pais?.codigoIso ?? null,
      },
    }));
  }
}
