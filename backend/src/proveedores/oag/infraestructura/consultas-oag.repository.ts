import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';
import { consultarMetricas } from '../../../operaciones/otp/infraestructura/consulta-metricas.repository.js';
import type { ConsultaMetricasDto } from '../../../operaciones/otp/dto/consulta-metricas.dto.js';
import { CAMPO_AEROLINEA } from './publicacion-oag.repository.js';

@Injectable()
export class ConsultasOagRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Métricas del mes con los códigos de sus aeropuertos. */
  async puntualidad(consulta: ConsultaMetricasDto) {
    const pagina = await consultarMetricas(
      this.prisma,
      consulta,
      undefined,
      true,
    );
    const ids = pagina.datos.flatMap((m) => [m.origenId, m.destinoId]);
    const aeropuertos = ids.length
      ? await this.prisma.models.Aeropuerto.where((a) => a.id.in(ids))
          .select('id', 'iata', 'icao')
          .all()
      : [];
    const codigos = new Map(aeropuertos.map((a) => [a.id, a.iata ?? a.icao]));
    return {
      ...pagina,
      datos: pagina.datos.map((m) => ({
        ...m,
        origen: codigos.get(m.origenId) ?? null,
        destino: codigos.get(m.destinoId) ?? null,
      })),
    };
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
