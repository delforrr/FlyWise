import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { IndicadoresAeropuertoService } from './indicadores-aeropuerto.service.js';
import { ApiErroresPublicos } from '../../common/documentacion/respuestas-api.js';

@ApiTags('Métricas OTP-15')
@ApiErroresPublicos()
@Controller('metricas/aeropuertos')
export class IndicadoresAeropuertoController {
  constructor(private readonly service: IndicadoresAeropuertoService) {}

  @Get(':id/indicadores')
  @ApiOperation({
    summary:
      'Puntualidad de llegada (EUROCONTROL) y actividad (ANAC) del aeropuerto; no es OTP-15',
  })
  @ApiResponse({
    status: 200,
    description: 'puntualidad y actividad; null si la fuente no lo cubre',
  })
  @ApiResponse({ status: 404, description: 'Aeropuerto inexistente' })
  consultar(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.consultar(id);
  }
}
