import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  JwtAuthGuard,
  RolesGuard,
  Roles,
  type Rol,
} from '../auth/auth.guard.js';
import { CurrentUser } from '../users/decorators/current-user.decorator.js';
import { ConsultaOperacionesService } from './consulta-operaciones.service.js';
import { ConsultaVuelosDto } from './dto/vuelo.dto.js';

// Las operaciones entran solo por ingesta y la publicación deriva las métricas: aquí es solo lectura.
@ApiTags('Administración de operaciones')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'OPERATOR')
@Controller('administracion/vuelos')
export class VuelosController {
  constructor(private readonly service: ConsultaOperacionesService) {}

  @Get()
  @ApiOperation({ summary: 'Lista operaciones finalizadas vigentes' })
  listar(
    @Query() consulta: ConsultaVuelosDto,
    @CurrentUser() actor: { rol: Rol },
  ) {
    return this.service.listar(consulta, actor.rol);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Detalle de una operación con la métrica mensual de su ruta',
  })
  detalle(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: { rol: Rol },
  ) {
    return this.service.detalle(id, actor.rol);
  }
}
