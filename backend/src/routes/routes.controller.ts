import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { RoutesService } from './routes.service.js';
import { ExploreRoutesDto } from './dto/explore-routes.dto.js';
import { QueryDirectRouteDto } from './dto/query-direct-route.dto.js';
import { GlobalRoutesDto } from './dto/global-routes.dto.js';
import { LecturaMapaService } from './lectura-mapa.service.js';

@ApiTags('Enlaces')
@Controller('rutas')
export class RoutesController {
  constructor(
    private readonly routesService: RoutesService,
    private readonly lecturaMapa: LecturaMapaService,
  ) {}

  @Get('globales')
  @ApiOperation({
    summary:
      'Lista una ruta por par de puntos con su puntualidad publicada del período',
  })
  global(@Query() dto: GlobalRoutesDto) {
    return this.lecturaMapa.globales(dto);
  }

  @Get('explorar')
  @ApiOperation({
    summary: 'Lista enlaces según los filtros indicados',
  })
  @ApiResponse({
    status: 200,
    description:
      'Período resuelto y rutas agrupadas con el resultado OTP-15 publicados',
  })
  explore(@Query() exploreDto: ExploreRoutesDto) {
    return this.lecturaMapa.explorar(exploreDto);
  }

  @Get('directas')
  @ApiOperation({
    summary: 'Consulta enlaces sin pasos intermedios entre dos puntos',
  })
  @ApiResponse({
    status: 200,
    description: 'Extremos, distancias y entidades asociadas',
  })
  @ApiResponse({
    status: 404,
    description: 'No hay enlaces coincidentes',
  })
  async findDirect(@Query() queryDto: QueryDirectRouteDto) {
    return this.routesService.findDirect(queryDto);
  }
}
