import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { RutasService } from './rutas.service.js';
import { ExplorarRutasDto } from './dto/explorar-rutas.dto.js';
import { ConsultaRutaDirectaDto } from './dto/consulta-ruta-directa.dto.js';
import { RutasGlobalesDto } from './dto/rutas-globales.dto.js';
import { LecturaMapaService } from '../../operaciones/otp/lectura-mapa.service.js';

@ApiTags('Enlaces')
@Controller('rutas')
export class RutasController {
  constructor(
    private readonly routesService: RutasService,
    private readonly lecturaMapa: LecturaMapaService,
  ) {}

  @Get('globales')
  @ApiOperation({
    summary:
      'Lista una ruta por par de puntos con su puntualidad publicada del período',
  })
  globales(@Query() dto: RutasGlobalesDto) {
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
  explorar(@Query() exploreDto: ExplorarRutasDto) {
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
  async buscarDirecta(@Query() queryDto: ConsultaRutaDirectaDto) {
    return this.routesService.buscarDirecta(queryDto);
  }
}
