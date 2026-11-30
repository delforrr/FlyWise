import { ContextoRutaDto } from './dto/contexto-ruta.dto.js';
import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ContextoRutaService } from './contexto-ruta.service.js';
import { MetricsService } from './metrics.service.js';
import { ConsultaMetricasDto } from './dto/consulta-metricas.dto.js';

@ApiTags('Métricas de rutas')
@Controller('metricas')
export class MetricsController {
  constructor(
    private readonly service: MetricsService,
    private readonly contexto: ContextoRutaService,
  ) {}
  @Get('rutas') consultar(@Query() consulta: ConsultaMetricasDto) {
    return this.service.consultar(consulta);
  }
  @Get('mapa/contexto') contextoRuta(@Query() consulta: ContextoRutaDto) {
    return this.contexto.consultar(consulta);
  }
  @Get('mapa/opciones') opcionesMapa() {
    return this.service.opcionesMapa();
  }
}
