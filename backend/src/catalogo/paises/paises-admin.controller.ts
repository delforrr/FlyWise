import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/seguridad/jwt-auth.guard.js';
import { Roles } from '../../common/seguridad/roles.decorator.js';
import { RolesGuard } from '../../common/seguridad/roles.guard.js';
import { ConsultaCatalogoDto } from '../../common/dto/consulta-catalogo.dto.js';
import { PaisesService } from './paises.service.js';
import { ApiAccesoAdministrativo } from '../../common/documentacion/respuestas-api.js';

// Los países llegan por la importación de catálogos; el panel los consulta para seleccionarlos por ID.
@ApiTags('Catálogo: administración')
@ApiAccesoAdministrativo()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'OPERATOR')
@Controller('administracion/paises')
export class PaisesAdminController {
  constructor(private readonly service: PaisesService) {}

  @Get()
  @ApiOperation({
    summary: 'Lista países con sus aeropuertos y aerolíneas vigentes',
  })
  listar(@Query() consulta: ConsultaCatalogoDto) {
    return this.service.listarAdmin(consulta);
  }
}
