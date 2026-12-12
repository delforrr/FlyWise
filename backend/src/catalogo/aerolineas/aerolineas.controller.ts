import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
import { AerolineasService } from './aerolineas.service.js';
import { ConsultaAerolineasDto } from './dto/consulta-aerolineas.dto.js';
import { CodigoAerolineaDto } from './dto/codigo-aerolinea.dto.js';
import { ApiErroresPublicos } from '../../common/documentacion/respuestas-api.js';

@ApiTags('Catálogo')
@ApiErroresPublicos()
@Controller('aerolineas')
export class AerolineasController {
  constructor(private readonly airlinesService: AerolineasService) {}

  @Get()
  @ApiOperation({
    summary: 'Lista aerolíneas con búsqueda y paginación',
  })
  @ApiResponse({ status: 200, description: 'Aerolíneas y datos de paginación' })
  async listar(@Query() queryDto: ConsultaAerolineasDto) {
    return this.airlinesService.listar(queryDto);
  }

  @Get('por-codigo/:codigo')
  @ApiOperation({
    summary: 'Consulta una aerolínea por código',
  })
  @ApiParam({
    name: 'codigo',
    example: 'AR',
    description: 'Código IATA o ICAO de la aerolínea',
  })
  @ApiResponse({
    status: 200,
    description: 'Aerolínea con hasta 20 de sus rutas',
  })
  @ApiResponse({ status: 404, description: 'Aerolínea no encontrada' })
  async buscarPorCodigo(@Param() { codigo }: CodigoAerolineaDto) {
    return this.airlinesService.buscarPorCodigo(codigo);
  }
}
