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
import {
  ApiCiudadDeAeropuerto,
  ApiErroresPublicos,
  ApiFuenteNoDisponible,
} from '../common/documentacion/respuestas-api.js';

@ApiTags('Destinos')
@ApiErroresPublicos()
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
      'Cada bloque que no se pudo obtener queda en null y se nombra en `errores`. ' +
      'Fuentes y licencias: docs/api.md, «Destinos».',
  })
  @ApiCiudadDeAeropuerto()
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
    description: 'Criterio de ranking y agrupación: docs/api.md, «Destinos».',
  })
  @ApiCiudadDeAeropuerto()
  @ApiFuenteNoDisponible('Wikivoyage')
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
      'Sin `origen` se usa EZE; sin token configurado responde `configurado: false`. ' +
      'Detalle: docs/api.md, «Destinos».',
  })
  @ApiCiudadDeAeropuerto()
  @ApiFuenteNoDisponible('Travelpayouts')
  @ApiParam({ name: 'iata', example: 'MAD' })
  precios(
    @Param() { iata }: CodigoIataDto,
    @Query() { origen }: ConsultaDestinoDto,
  ) {
    return this.preciosPasajes.precios(iata, origen);
  }
}
