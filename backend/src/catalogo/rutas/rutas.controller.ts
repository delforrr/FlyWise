import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { RutasService } from './rutas.service.js';
import { ExplorarRutasDto } from './dto/explorar-rutas.dto.js';
import { ConsultaRutaDirectaDto } from './dto/consulta-ruta-directa.dto.js';
import { RutasGlobalesDto } from './dto/rutas-globales.dto.js';
import { LecturaMapaService } from '../../operaciones/otp/lectura-mapa.service.js';
import { ApiErroresPublicos } from '../../common/documentacion/respuestas-api.js';

@ApiTags('Catálogo')
@ApiErroresPublicos()
@Controller('rutas')
export class RutasController {
  constructor(
    private readonly routesService: RutasService,
    private readonly lecturaMapa: LecturaMapaService,
  ) {}

  @Get('globales')
  @ApiOperation({
    summary:
      'Rutas del mapa global (una por par de aeropuertos) con su puntualidad del período',
  })
  globales(@Query() dto: RutasGlobalesDto) {
    return this.lecturaMapa.globales(dto);
  }

  @Get('explorar')
  @ApiOperation({
    summary: 'Rutas que cumplen los filtros, agrupadas por par de aeropuertos',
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
    summary: 'Rutas directas (sin escalas) entre dos aeropuertos',
  })
  @ApiResponse({
    status: 200,
    description: 'Aeropuertos, distancia y aerolíneas que la operan',
  })
  @ApiResponse({
    status: 404,
    description: 'No hay rutas directas entre esos aeropuertos',
  })
  async buscarDirecta(@Query() queryDto: ConsultaRutaDirectaDto) {
    return this.routesService.buscarDirecta(queryDto);
  }
}
