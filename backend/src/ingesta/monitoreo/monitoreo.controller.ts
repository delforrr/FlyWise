import { Controller, Sse, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Observable } from 'rxjs';
import { JwtAuthGuard } from '../../common/seguridad/jwt-auth.guard.js';
import { Roles } from '../../common/seguridad/roles.decorator.js';
import { RolesGuard } from '../../common/seguridad/roles.guard.js';
import { MonitoreoService, type EventoMonitoreo } from './monitoreo.service.js';

@ApiTags('Cargas de datos')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('etl')
export class MonitoreoController {
  constructor(private readonly monitoreo: MonitoreoService) {}

  @Sse('monitoreo/stream')
  @ApiOperation({
    summary: 'Estado en vivo de las colas y las ejecuciones activas (SSE)',
    description:
      'Emite cada 2 s un evento `instantanea` con los conteos de trabajos por cola y las ejecuciones ' +
      'pendientes o en curso con su avance real (`filasProcesadas / filasTotales`; `progresoPercent` es ' +
      'null si el total aún no se conoce). Ante un fallo de lectura emite un evento `error`. ' +
      'Requiere el encabezado Authorization: Bearer (no EventSource nativo: usar fetch).',
  })
  stream(): Observable<EventoMonitoreo> {
    return this.monitoreo.flujo();
  }
}
