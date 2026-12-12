import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { DestinosService } from './destinos.service.js';
import { ConsultaItinerarioDto } from './dto/consulta-itinerario.dto.js';
import { ItinerarioService } from './itinerario.service.js';
import { PreciosService } from './precios.service.js';
import { CodigoIataDto } from './dto/codigo-iata.dto.js';
import {
  BuscarDestinosDto,
  ConsultaDestinoDto,
} from './dto/consulta-destinos.dto.js';

@ApiTags('Destinos')
@Controller('destinos')
export class DestinosController {
  constructor(
    private readonly destinos: DestinosService,
    private readonly itinerarios: ItinerarioService,
    private readonly preciosPasajes: PreciosService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Busca ciudades del catálogo por nombre o IATA (máximo 10)',
  })
  buscar(@Query() { q }: BuscarDestinosDto) {
    return this.destinos.buscar(q);
  }

  // Declarada antes de :iata para que «destacados» no se lea como un código.
  @Get('destacados')
  @ApiOperation({ summary: 'Las ciudades más conectadas del catálogo' })
  destacados() {
    return this.destinos.destacados();
  }

  @Get(':iata')
  @ApiOperation({
    summary: 'Ficha turística de la ciudad del aeropuerto',
    description:
      'Agrupa los aeropuertos de la ciudad. Guía de Wikivoyage (CC BY-SA 4.0) con portada y ' +
      'galería de Wikimedia Commons (licencia del autor), datos prácticos de Wikidata (CC0), eventos de ' +
      'GDACS de los últimos 30 días cerca de la ciudad, clima y mejor época de Open-Meteo (CC BY 4.0) ' +
      'y llegadas directas con OTP-15. Cada ' +
      'bloque que no se pudo obtener queda en null y se nombra en `errores`.',
  })
  @ApiParam({ name: 'iata', example: 'EZE' })
  consultar(
    @Param() { iata }: CodigoIataDto,
    @Query() { origen }: ConsultaDestinoDto,
  ) {
    return this.destinos.consultar(iata, origen);
  }

  @Get(':iata/itinerario')
  @ApiOperation({
    summary: 'Itinerario sugerido por días con las atracciones más populares',
    description:
      'Atracciones de «Ver» y «Hacer» de Wikivoyage con ubicación, rankeadas por sitelinks de ' +
      'Wikidata y agrupadas por cercanía (PostGIS), hasta 4 por día. 503 si la guía no responde.',
  })
  @ApiParam({ name: 'iata', example: 'MAD' })
  itinerario(
    @Param() { iata }: CodigoIataDto,
    @Query() { dias }: ConsultaItinerarioDto,
  ) {
    return this.itinerarios.itinerario(iata, dias);
  }

  @Get(':iata/precios')
  @ApiOperation({
    summary: 'Precio orientativo más bajo por mes desde un origen (USD)',
    description:
      'Ida y vuelta más barata por mes que vieron los usuarios de Aviasales (Travelpayouts Data API), ' +
      'del más barato al más caro y cacheada 12 h. Sin `origen` se usa EZE. Sin token configurado ' +
      'responde `configurado: false`; 503 si la fuente no responde.',
  })
  @ApiParam({ name: 'iata', example: 'MAD' })
  precios(
    @Param() { iata }: CodigoIataDto,
    @Query() { origen }: ConsultaDestinoDto,
  ) {
    return this.preciosPasajes.precios(iata, origen);
  }
}
