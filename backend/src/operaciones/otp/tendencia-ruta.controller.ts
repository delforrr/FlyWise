import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ParRutaDto } from './dto/consulta-mapa.dto.js';
import { TendenciaRutaService } from './tendencia-ruta.service.js';
import { ApiErroresPublicos } from '../../common/documentacion/respuestas-api.js';

@ApiTags('Métricas OTP-15')
@ApiErroresPublicos()
@Controller('metricas')
export class TendenciaRutaController {
  constructor(private readonly tendencias: TendenciaRutaService) {}

  @Get('tendencia')
  @ApiOperation({
    summary:
      'Evolución mensual (doce meses cerrados) de OTP-15, cancelación y demora de una ruta, por aerolínea y total',
  })
  tendencia(@Query() par: ParRutaDto) {
    return this.tendencias.consultar(par);
  }
}
