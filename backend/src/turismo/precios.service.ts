import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MONEDA } from './adaptador/travelpayouts.js';
import { DestinosRepository } from './destinos.repository.js';
import { FuentesTurismo } from './fuentes-turismo.js';
import { aeropuertosDeCiudad } from './lugar-turistico.js';

/** Origen cuando la ficha no viene del mapa: el aeropuerto principal del país del proyecto. */
export const ORIGEN_POR_DEFECTO = 'EZE';

/**
 * Precios orientativos de pasajes (RF-04.1): el más barato de ida y vuelta por mes desde
 * un origen hasta la ciudad, según Travelpayouts. Sin `TRAVELPAYOUTS_TOKEN` el bloque se
 * informa como no configurado en lugar de fallar.
 */
@Injectable()
export class PreciosService {
  private readonly logger = new Logger(PreciosService.name);

  constructor(
    private readonly repository: DestinosRepository,
    private readonly fuentes: FuentesTurismo,
    private readonly entorno: ConfigService,
  ) {}

  async precios(iata: string, origenPedido?: string) {
    const aeropuertos = await aeropuertosDeCiudad(
      this.repository,
      iata.toUpperCase(),
    );
    const destino = aeropuertos[0].iata;
    const origen = (origenPedido ?? ORIGEN_POR_DEFECTO).toUpperCase();
    const token = this.entorno.get<string>('TRAVELPAYOUTS_TOKEN');
    const base = {
      origen,
      // El frontend elige el origen por nombre: necesita mostrar el que se cotizó.
      origenAeropuerto: await this.repository.aeropuertoPorIata(origen),
      destino,
      moneda: MONEDA,
      fuente: 'Aviasales (Travelpayouts)' as const,
      url: 'https://www.aviasales.com/',
    };
    // Mismo aeropuerto o misma ciudad: no hay tramo que cotizar.
    if (!token || aeropuertos.some((a) => a.iata === origen))
      return { ...base, configurado: Boolean(token), precios: [] };
    const precios = await this.fuentes
      .preciosMensuales(origen, destino, token)
      .catch((error: unknown) => {
        this.logger.warn(`Precios sin datos: ${String(error)}`);
        throw new ServiceUnavailableException(
          'El servicio de precios no respondió; probá en unos minutos',
        );
      });
    const nombres = await this.repository.nombresAerolineas([
      ...new Set(precios.flatMap((p) => p.aerolinea ?? [])),
    ]);
    return {
      ...base,
      configurado: true,
      precios: precios.map((p) => ({
        ...p,
        nombreAerolinea: (p.aerolinea && nombres.get(p.aerolinea)) ?? null,
      })),
    };
  }
}
