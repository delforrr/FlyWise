import { BadRequestException, Injectable } from '@nestjs/common';
import { mesesCerrados } from '../../operaciones/dominio/periodos.js';
import type { AlcanceOperaciones } from '../../ingesta/aplicacion/configuracion-proceso.js';
import type { ParametrosTramoOag, TramoOag } from './aplicacion/alcance-oag.js';
import { CatalogoOagRepository } from './infraestructura/catalogo-oag.repository.js';

/** Alcance de una carga OAG por tramo. */
export type ParametrosOag = AlcanceOperaciones;

/** Traduce tramos configurados (aeropuertos) a códigos inequívocos para consultar OAG. */
@Injectable()
export class ResolverAlcanceOag {
  constructor(private readonly catalogo: CatalogoOagRepository) {}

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
    const [origen, destino] = await Promise.all(
      [config.origenId, config.destinoId].map((id) =>
        this.catalogo.buscarAeropuertoActivo(id),
      ),
    );
    if (!origen || !destino)
      throw new BadRequestException('Aeropuerto no disponible');
    for (const campo of ['iata', 'icao'] as const) {
      const codigos = await this.codigosInequivocos(origen, destino, campo);
      if (codigos) return { ...config, ...codigos };
    }
    throw new BadRequestException(
      'El tramo no tiene códigos IATA o ICAO inequívocos',
    );
  }

  /** El tipo de código sirve si ambos extremos lo tienen, distinto, y ningún otro aeropuerto lo comparte. */
  private async codigosInequivocos(
    origen: Record<'iata' | 'icao', string | null>,
    destino: Record<'iata' | 'icao', string | null>,
    campo: 'iata' | 'icao',
  ) {
    const origenCodigo = origen[campo];
    const destinoCodigo = destino[campo];
    if (!origenCodigo || !destinoCodigo || origenCodigo === destinoCodigo)
      return null;
    const [origenes, destinos] = await Promise.all(
      [origenCodigo, destinoCodigo].map((codigo) =>
        this.catalogo.aeropuertosActivosPorCodigo(campo, codigo),
      ),
    );
    if (origenes.length !== 1 || destinos.length !== 1) return null;
    return {
      origenCodigo,
      destinoCodigo,
      tipoCodigo: campo === 'iata' ? ('IATA' as const) : ('ICAO' as const),
    };
  }
}
