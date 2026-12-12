import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/seguridad/jwt-auth.guard.js';
import { RolesGuard } from '../../common/seguridad/roles.guard.js';
import { Roles } from '../../common/seguridad/roles.decorator.js';
import { type Rol } from '../../common/seguridad/rol.js';
import { UsuarioActual } from '../../common/seguridad/usuario-actual.decorator.js';
import { ConsultaOperacionesService } from './consulta-operaciones.service.js';
import { ConsultaVuelosDto } from './dto/vuelo.dto.js';
import { ApiAccesoAdministrativo } from '../../common/documentacion/respuestas-api.js';

// Las operaciones entran solo por ingesta y la publicación deriva las métricas: aquí es solo lectura.
@ApiTags('Ingesta')
@ApiAccesoAdministrativo()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'OPERATOR')
@Controller('administracion/vuelos')
export class VuelosController {
  constructor(private readonly service: ConsultaOperacionesService) {}

  @Get()
  @ApiOperation({ summary: 'Lista operaciones finalizadas vigentes' })
  listar(
    @Query() consulta: ConsultaVuelosDto,
    @UsuarioActual() actor: { rol: Rol },
  ) {
    return this.service.listar(consulta, actor.rol);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Detalle de una operación con la métrica mensual de su ruta',
  })
  detalle(
    @Param('id', new ParseUUIDPipe()) id: string,
    @UsuarioActual() actor: { rol: Rol },
  ) {
    return this.service.detalle(id, actor.rol);
  }
}
