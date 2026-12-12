import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
import { AeropuertosService } from './aeropuertos.service.js';
import { CatalogoAeropuertosDto } from './dto/catalogo-aeropuertos.dto.js';
import { BuscarAeropuertosDto } from './dto/buscar-aeropuertos.dto.js';
import { AeropuertosCercanosDto } from './dto/aeropuertos-cercanos.dto.js';
import { CodigoAeropuertoDto } from './dto/codigo-aeropuerto.dto.js';

@ApiTags('Puntos')
@Controller('aeropuertos')
export class AeropuertosController {
  constructor(private readonly airportsService: AeropuertosService) {}

  @Get('catalogo')
  @ApiOperation({ summary: 'Lista puntos con límite y desplazamiento' })
  @ApiResponse({
    status: 200,
    description: 'Puntos ordenados por cantidad de enlaces',
  })
  catalogo(@Query() dto: CatalogoAeropuertosDto) {
    return this.airportsService.catalogo(dto);
  }

  @Get('buscar')
  @ApiOperation({
    summary: 'Busca puntos por código, nombre o localidad',
  })
  @ApiResponse({
    status: 200,
    description:
      'Códigos exactos primero, luego coincidencias por nombre o localidad',
  })
  async buscar(@Query() searchDto: BuscarAeropuertosDto) {
    return this.airportsService.buscar(searchDto);
  }

  @Get('cercanos')
  @ApiOperation({
    summary: 'Busca puntos dentro de un radio',
  })
  @ApiResponse({
    status: 200,
    description: 'Hasta 50 puntos ordenados por distancia',
  })
  async cercanos(@Query() nearbyDto: AeropuertosCercanosDto) {
    return this.airportsService.cercanos(nearbyDto);
  }

  @Get('por-codigo/:codigo')
  @ApiOperation({
    summary: 'Consulta un punto por código',
  })
  @ApiParam({
    name: 'codigo',
    description: 'Código iata o icao del punto',
    example: 'EZE',
  })
  @ApiResponse({
    status: 200,
    description: 'Punto con coordenadas y hasta 10 enlaces asociados',
  })
  @ApiResponse({
    status: 404,
    description: 'Punto no encontrado',
  })
  async buscarPorCodigo(@Param() { codigo }: CodigoAeropuertoDto) {
    return this.airportsService.buscarPorCodigo(codigo);
  }
}
