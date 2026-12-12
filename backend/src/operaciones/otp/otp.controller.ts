import { ContextoRutaDto } from './dto/contexto-ruta.dto.js';
import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ContextoRutaService } from './contexto-ruta.service.js';
import { OtpService } from './otp.service.js';
import { ConsultaMetricasDto } from './dto/consulta-metricas.dto.js';
import { ApiErroresPublicos } from '../../common/documentacion/respuestas-api.js';

@ApiTags('Métricas OTP-15')
@ApiErroresPublicos()
@Controller('metricas')
export class OtpController {
  constructor(
    private readonly service: OtpService,
    private readonly contexto: ContextoRutaService,
  ) {}
  @ApiOperation({
    summary: 'OTP-15, cancelaciones y demora por ruta y aerolínea, con filtros',
  })
  @Get('rutas')
  consultar(@Query() consulta: ConsultaMetricasDto) {
    return this.service.consultar(consulta);
  }
  @ApiOperation({
    summary:
      'Contexto de una ruta del mapa en el período: aerolíneas, vuelos y fuentes',
  })
  @Get('mapa/contexto')
  contextoRuta(@Query() consulta: ContextoRutaDto) {
    return this.contexto.consultar(consulta);
  }
  @Get('resumen')
  @ApiOperation({
    summary:
      'Resumen público de la red: OTP-15 ponderado por vuelos del último período publicado',
  })
  @ApiResponse({
    status: 200,
    description:
      'periodo (AAAA-MM o null), otp15 (% o null), nivel (ALTA, MEDIA, BAJA, SIN_OTP o SIN_DATOS), rutasConMetrica y aerolineasConMetrica',
  })
  resumen() {
    return this.service.resumen();
  }
  @ApiOperation({
    summary:
      'Períodos publicados y aerolíneas con métricas para los filtros del mapa',
  })
  @Get('mapa/opciones')
  opcionesMapa() {
    return this.service.opcionesMapa();
  }
}
