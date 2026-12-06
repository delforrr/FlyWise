import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/seguridad/jwt-auth.guard.js';
import { Roles } from '../../common/seguridad/roles.decorator.js';
import { RolesGuard } from '../../common/seguridad/roles.guard.js';
import { EstadisticasService } from './estadisticas.service.js';

@ApiTags('Administración')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('administracion/estadisticas')
export class EstadisticasController {
  constructor(private readonly estadisticas: EstadisticasService) {}

  @Get()
  @ApiOperation({
    summary:
      'Métricas del sistema: totales, aporte por fuente y latencia de la API',
    description:
      'Totales de vuelos, rutas, rutas con métrica OTP, aeropuertos, aerolíneas y métricas de ruta; ' +
      'registros y último período publicado por fuente; y latencia p50/p95 (ms) por endpoint sobre ' +
      'las últimas 500 respuestas correctas de cada ruta plantilla.',
  })
  obtener() {
    return this.estadisticas.estadisticas();
  }
}
