import { BadRequestException, Injectable } from '@nestjs/common';
import { mesesCerrados } from '../infrastructure/programacion-servicio.js';
import { PrismaService } from '../../infrastructure/postgres/prisma.service.js';
import type {
  ParametrosTramoOag,
  TramoOag,
} from '../application/oag/alcance-oag.js';

/** Alcance de una carga OAG por tramo. */
export type ParametrosOag = {
  periodo: string;
  origenId?: string;
  destinoId?: string;
  tramos?: { origenId: string; destinoId: string }[];
};

/** Traduce tramos configurados (aeropuertos) a códigos inequívocos para consultar OAG. */
@Injectable()
export class ResolverAlcanceOag {
  constructor(private readonly prisma: PrismaService) {}

  resolverTramos(config: ParametrosOag, zonaHoraria?: string) {
    const { origenId, destinoId, periodo } = config;
    const tramos =
      config.tramos ?? (origenId && destinoId ? [{ origenId, destinoId }] : []);
    if (!tramos.length)
      throw new BadRequestException('Seleccioná al menos un tramo');
    const claves = new Set(
      tramos.map(({ origenId, destinoId }) =>
        JSON.stringify([origenId, destinoId]),
      ),
    );
    if (claves.size !== tramos.length)
      throw new BadRequestException('Los tramos deben ser distintos');
    return Promise.all(
      tramos.map(({ origenId, destinoId }) =>
        this.resolverAlcance(
          {
            origenId,
            destinoId,
            periodo,
          },
          zonaHoraria,
        ),
      ),
    );
  }

  async resolverAlcance(
    config: ParametrosTramoOag,
    zonaHoraria = 'America/Argentina/Buenos_Aires',
    reintento = false,
  ): Promise<TramoOag> {
    if (!reintento && !mesesCerrados(zonaHoraria, 12).includes(config.periodo))
      throw new BadRequestException(
        'Seleccioná uno de los últimos 12 meses cerrados',
      );
    if (config.origenId === config.destinoId)
      throw new BadRequestException('Origen y destino deben ser distintos');
    const aeropuertos = this.prisma.models.Aeropuerto;
    const [origen, destino] = await Promise.all(
      [config.origenId, config.destinoId].map((id) =>
        aeropuertos.first({ id, archivadoEn: null }),
      ),
    );
    if (!origen || !destino)
      throw new BadRequestException('Aeropuerto no disponible');
    for (const campo of ['iata', 'icao'] as const) {
      const origenCodigo = origen[campo];
      const destinoCodigo = destino[campo];
      if (!origenCodigo || !destinoCodigo || origenCodigo === destinoCodigo)
        continue;
      const [origenes, destinos] = await Promise.all(
        [origenCodigo, destinoCodigo].map((codigo) =>
          aeropuertos
            .where({ [campo]: codigo, archivadoEn: null })
            .limit(2)
            .all(),
        ),
      );
      if (origenes.length === 1 && destinos.length === 1)
        return {
          ...config,
          origenCodigo,
          destinoCodigo,
          tipoCodigo: campo === 'iata' ? 'IATA' : 'ICAO',
        };
    }
    throw new BadRequestException(
      'El tramo no tiene códigos IATA o ICAO inequívocos',
    );
  }
}
