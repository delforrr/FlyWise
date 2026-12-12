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
  CrearAeropuertoDto,
  EditarAeropuertoDto,
} from './dto/administrar-aeropuerto.dto.js';
import { AeropuertosService } from './aeropuertos.service.js';
import { ApiAccesoAdministrativo } from '../../common/documentacion/respuestas-api.js';

@ApiTags('Catálogo: administración')
@ApiAccesoAdministrativo()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'OPERATOR')
@Controller('administracion/aeropuertos')
export class AeropuertosAdminController {
  constructor(private readonly service: AeropuertosService) {}
  @ApiOperation({
    summary: 'Lista los aeropuertos del catálogo, incluidas las archivadas',
  })
  @Get()
  listar(@Query() consulta: ConsultaCatalogoDto) {
    return this.service.listarAdmin(consulta);
  }
  @ApiOperation({ summary: 'Detalle de un aeropuerto para editar' })
  @Get(':id')
  detalle(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.detalleAdmin(id);
  }
  @ApiOperation({ summary: 'Da de alta un aeropuerto cargada a mano' })
  @Post()
  crear(@Body() datos: CrearAeropuertoDto) {
    return this.service.crearAdmin(datos);
  }
  @ApiOperation({
    summary: 'Edita un aeropuerto; la protege de las cargas automáticas',
  })
  @Patch(':id')
  editar(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() datos: EditarAeropuertoDto,
  ) {
    return this.service.editarAdmin(id, datos);
  }
  @ApiOperation({ summary: 'Archiva un aeropuerto' })
  @Delete(':id')
  @HttpCode(204)
  archivar(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.archivarAdmin(id);
  }
}
