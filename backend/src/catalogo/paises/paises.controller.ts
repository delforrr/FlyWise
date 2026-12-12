import { Controller, Get, Param } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
import { PaisesService } from './paises.service.js';
import { NombrePaisDto } from './dto/nombre-pais.dto.js';
import { ApiErroresPublicos } from '../../common/documentacion/respuestas-api.js';

@ApiTags('Catálogo')
@ApiErroresPublicos()
@Controller('paises')
export class PaisesController {
  constructor(private readonly countriesService: PaisesService) {}

  @Get()
  @ApiOperation({
    summary: 'Lista los países',
  })
  @ApiResponse({ status: 200, description: 'Países del catálogo' })
  async listar() {
    return this.countriesService.listar();
  }

  @Get(':nombre')
  @ApiOperation({
    summary: 'Consulta un país por nombre',
  })
  @ApiParam({
    name: 'nombre',
    example: 'Argentina',
    description: 'Nombre del país',
  })
  @ApiResponse({
    status: 200,
    description: 'País con hasta 50 de sus aeropuertos',
  })
  @ApiResponse({ status: 404, description: 'País no encontrado' })
  async buscarPorNombre(@Param() { nombre }: NombrePaisDto) {
    return this.countriesService.buscarPorNombre(nombre);
  }
}
