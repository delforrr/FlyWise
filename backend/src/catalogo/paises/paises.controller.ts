import { Controller, Get, Param } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
import { PaisesService } from './paises.service.js';
import { NombrePaisDto } from './dto/nombre-pais.dto.js';

@ApiTags('Agrupaciones')
@Controller('paises')
export class PaisesController {
  constructor(private readonly countriesService: PaisesService) {}

  @Get()
  @ApiOperation({
    summary: 'Lista agrupaciones',
  })
  @ApiResponse({ status: 200, description: 'Agrupaciones disponibles' })
  async listar() {
    return this.countriesService.listar();
  }

  @Get(':nombre')
  @ApiOperation({
    summary: 'Consulta una agrupación por nombre',
  })
  @ApiParam({
    name: 'nombre',
    example: 'Argentina',
    description: 'Nombre de la agrupación',
  })
  @ApiResponse({
    status: 200,
    description: 'Agrupación con hasta 50 puntos asociados',
  })
  @ApiResponse({ status: 404, description: 'Agrupación no encontrada' })
  async buscarPorNombre(@Param() { nombre }: NombrePaisDto) {
    return this.countriesService.buscarPorNombre(nombre);
  }
}
