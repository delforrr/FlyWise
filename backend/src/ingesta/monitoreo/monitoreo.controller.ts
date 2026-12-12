import { Controller, Headers, Sse, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { takeUntil, timer, type Observable } from 'rxjs';
import { JwtAuthGuard } from '../../common/seguridad/jwt-auth.guard.js';
import { Roles } from '../../common/seguridad/roles.decorator.js';
import { RolesGuard } from '../../common/seguridad/roles.guard.js';
import { vencimientoToken } from '../../common/seguridad/vencimiento-token.js';
import { MonitoreoService, type EventoMonitoreo } from './monitoreo.service.js';
import { ApiAccesoAdministrativo } from '../../common/documentacion/respuestas-api.js';

/** Sin `exp` legible (no debería ocurrir: el acceso siempre vence) el flujo dura a lo sumo esto. */
const DURACION_MAXIMA_SIN_VENCIMIENTO_MS = 15 * 60 * 1000;

@ApiTags('Ingesta')
@ApiAccesoAdministrativo()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('etl')
export class MonitoreoController {
  constructor(private readonly monitoreo: MonitoreoService) {}

  @Sse('monitoreo/stream')
  @ApiOperation({
    summary: 'Estado en vivo de las colas y las ejecuciones activas (SSE)',
    description:
      'Requiere Authorization: Bearer, así que se consume con fetch y no con EventSource. ' +
      'Eventos y reconexión: docs/api.md, «Monitoreo en vivo».',
  })
  stream(
    @Headers('authorization') autorizacion?: string,
  ): Observable<EventoMonitoreo> {
    // El guard solo valida al abrir la conexión: sin este corte, un token vencido (o un
    // usuario degradado) seguiría recibiendo el estado de las colas indefinidamente.
    const vence =
      vencimientoToken(autorizacion) ??
      new Date(Date.now() + DURACION_MAXIMA_SIN_VENCIMIENTO_MS);
    return this.monitoreo.flujo().pipe(takeUntil(timer(vence)));
  }
}
