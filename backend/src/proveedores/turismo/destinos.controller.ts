import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { DestinosService } from './destinos.service.js';
import { CodigoIataDto } from './dto/codigo-iata.dto.js';

@ApiTags('Destinos')
@Controller('destinos')
export class DestinosController {
  constructor(private readonly destinos: DestinosService) {}

  @Get(':iata')
  @ApiOperation({
    summary:
      'Información del destino: qué ver y hacer (Wikivoyage, CC BY-SA) y aviso de viaje del país (Gobierno de Canadá)',
  })
  @ApiParam({ name: 'iata', example: 'MAD' })
  consultar(@Param() { iata }: CodigoIataDto) {
    return this.destinos.consultar(iata);
  }
}
