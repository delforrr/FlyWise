import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
import { AerolineasService } from './aerolineas.service.js';
import { ConsultaAerolineasDto } from './dto/consulta-aerolineas.dto.js';

@ApiTags('Entidades')
@Controller('aerolineas')
export class AerolineasController {
  constructor(private readonly airlinesService: AerolineasService) {}

  @Get()
  @ApiOperation({
    summary: 'Lista entidades con búsqueda y paginación',
  })
  @ApiResponse({ status: 200, description: 'Entidades y datos de paginación' })
  async listar(@Query() queryDto: ConsultaAerolineasDto) {
    return this.airlinesService.listar(queryDto);
  }

  @Get('por-codigo/:codigo')
  @ApiOperation({
    summary: 'Consulta una entidad por código',
  })
  @ApiParam({
    name: 'codigo',
    example: 'AR',
    description: 'Código iata o icao de la entidad',
  })
  @ApiResponse({
    status: 200,
    description: 'Entidad con hasta 20 enlaces asociados',
  })
  @ApiResponse({ status: 404, description: 'Entidad no encontrada' })
  async buscarPorCodigo(@Param('codigo') code: string) {
    return this.airlinesService.buscarPorCodigo(code);
  }
}
