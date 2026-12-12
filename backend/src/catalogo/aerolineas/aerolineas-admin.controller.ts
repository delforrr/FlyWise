import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/seguridad/jwt-auth.guard.js';
import { RolesGuard } from '../../common/seguridad/roles.guard.js';
import { Roles } from '../../common/seguridad/roles.decorator.js';
import { ConsultaCatalogoDto } from '../../common/dto/consulta-catalogo.dto.js';
import {
  CrearAerolineaDto,
  EditarAerolineaDto,
} from './dto/administrar-aerolinea.dto.js';
import { AerolineasService } from './aerolineas.service.js';
import { ApiAccesoAdministrativo } from '../../common/documentacion/respuestas-api.js';

@ApiTags('Catálogo: administración')
@ApiAccesoAdministrativo()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'OPERATOR')
@Controller('administracion/aerolineas')
export class AerolineasAdminController {
  constructor(private readonly service: AerolineasService) {}
  @ApiOperation({
    summary: 'Lista las aerolíneas del catálogo, incluidas las archivadas',
  })
  @Get()
  listar(@Query() consulta: ConsultaCatalogoDto) {
    return this.service.listarAdmin(consulta);
  }
  @ApiOperation({ summary: 'Detalle de una aerolínea para editar' })
  @Get(':id')
  detalle(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.detalleAdmin(id);
  }
  @ApiOperation({ summary: 'Da de alta una aerolínea cargada a mano' })
  @Post()
  crear(@Body() datos: CrearAerolineaDto) {
    return this.service.crearAdmin(datos);
  }
  @ApiOperation({
    summary: 'Edita una aerolínea; la protege de las cargas automáticas',
  })
  @Patch(':id')
  editar(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() datos: EditarAerolineaDto,
  ) {
    return this.service.editarAdmin(id, datos);
  }
  @ApiOperation({ summary: 'Archiva una aerolínea' })
  @Delete(':id')
  @HttpCode(204)
  archivar(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.archivarAdmin(id);
  }
}
