import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/seguridad/jwt-auth.guard.js';
import { Roles } from '../../common/seguridad/roles.decorator.js';
import { RolesGuard } from '../../common/seguridad/roles.guard.js';
import { HistorialProcesos } from './historial-procesos.service.js';
import { ApiAccesoAdministrativo } from '../../common/documentacion/respuestas-api.js';

@ApiTags('Ingesta')
@ApiAccesoAdministrativo()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('etl')
export class HistorialController {
  constructor(private readonly pipelines: HistorialProcesos) {}

  @Get('historial')
  @ApiOperation({ summary: 'Consulta el historial de ejecuciones' })
  historial() {
    return this.pipelines.historial();
  }
}
