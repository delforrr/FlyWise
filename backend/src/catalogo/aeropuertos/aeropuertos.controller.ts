import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
import { AeropuertosService } from './aeropuertos.service.js';
import { CatalogoAeropuertosDto } from './dto/catalogo-aeropuertos.dto.js';
import { BuscarAeropuertosDto } from './dto/buscar-aeropuertos.dto.js';
import { AeropuertosCercanosDto } from './dto/aeropuertos-cercanos.dto.js';
import { CodigoAeropuertoDto } from './dto/codigo-aeropuerto.dto.js';
import { ApiErroresPublicos } from '../../common/documentacion/respuestas-api.js';

@ApiTags('Catálogo')
@ApiErroresPublicos()
@Controller('aeropuertos')
export class AeropuertosController {
  constructor(private readonly airportsService: AeropuertosService) {}

  @Get('catalogo')
  @ApiOperation({ summary: 'Lista aeropuertos con límite y desplazamiento' })
  @ApiResponse({
    status: 200,
    description: 'Aeropuertos ordenados por cantidad de rutas',
  })
  catalogo(@Query() dto: CatalogoAeropuertosDto) {
    return this.airportsService.catalogo(dto);
  }

  @Get('buscar')
  @ApiOperation({
    summary: 'Busca aeropuertos por código, nombre o ciudad',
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
    summary: 'Busca aeropuertos dentro de un radio',
  })
  @ApiResponse({
    status: 200,
    description: 'Hasta 50 aeropuertos ordenados por distancia',
  })
  async cercanos(@Query() nearbyDto: AeropuertosCercanosDto) {
    return this.airportsService.cercanos(nearbyDto);
  }

  @Get('por-codigo/:codigo')
  @ApiOperation({
    summary: 'Consulta un aeropuerto por código',
  })
  @ApiParam({
    name: 'codigo',
    description: 'Código IATA o ICAO del aeropuerto',
    example: 'EZE',
  })
  @ApiResponse({
    status: 200,
    description: 'Aeropuerto con coordenadas y hasta 10 de sus rutas',
  })
  @ApiResponse({
    status: 404,
    description: 'Aeropuerto no encontrado',
  })
  async buscarPorCodigo(@Param() { codigo }: CodigoAeropuertoDto) {
    return this.airportsService.buscarPorCodigo(codigo);
  }
}
