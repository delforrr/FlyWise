import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, Roles, RolesGuard } from '../auth/auth.guard.js';
import { ConsultaCatalogoDto } from '../common/dto/consulta-catalogo.dto.js';
import { CountriesService } from './countries.service.js';

// Los países llegan por la importación de catálogos; el panel los consulta para seleccionarlos por ID.
@ApiTags('Administración de países')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'OPERATOR')
@Controller('administracion/paises')
export class AdministracionPaisesController {
  constructor(private readonly service: CountriesService) {}

  @Get()
  @ApiOperation({
    summary: 'Lista países con sus aeropuertos y aerolíneas vigentes',
  })
  listar(@Query() consulta: ConsultaCatalogoDto) {
    return this.service.listarAdmin(consulta);
  }
}
