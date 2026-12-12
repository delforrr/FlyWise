import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ConsultaEscalasDto } from './dto/consulta-mapa.dto.js';
import { EscalasService } from './escalas.service.js';
import { ApiErroresPublicos } from '../../common/documentacion/respuestas-api.js';

@ApiTags('Métricas OTP-15')
@ApiErroresPublicos()
@Controller('metricas')
export class EscalasController {
  constructor(private readonly escalas: EscalasService) {}

  @Get('escalas')
  @ApiOperation({
    summary:
      'Conexiones con una escala (A→X→B, vuelo directo en cada tramo) y OTP-15 combinado aproximado como producto de los tramos',
  })
  conexionesConEscala(@Query() consulta: ConsultaEscalasDto) {
    return this.escalas.consultar(consulta);
  }
}
