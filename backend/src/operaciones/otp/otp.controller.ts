import { ContextoRutaDto } from './dto/contexto-ruta.dto.js';
import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ContextoRutaService } from './contexto-ruta.service.js';
import { OtpService } from './otp.service.js';
import { ConsultaMetricasDto } from './dto/consulta-metricas.dto.js';

@ApiTags('Métricas de rutas')
@Controller('metricas')
export class OtpController {
  constructor(
    private readonly service: OtpService,
    private readonly contexto: ContextoRutaService,
  ) {}
  @Get('rutas') consultar(@Query() consulta: ConsultaMetricasDto) {
    return this.service.consultar(consulta);
  }
  @Get('mapa/contexto') contextoRuta(@Query() consulta: ContextoRutaDto) {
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
  @Get('mapa/opciones') opcionesMapa() {
    return this.service.opcionesMapa();
  }
}
