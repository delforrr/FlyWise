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
import {
  CrearRutaDto,
  EditarRutaDto,
  CrearOfertaRutaDto,
  EditarOfertaRutaDto,
  ConsultaRutasAdminDto,
} from './dto/administrar-ruta.dto.js';
import { RutasService } from './rutas.service.js';
import { ApiAccesoAdministrativo } from '../../common/documentacion/respuestas-api.js';

@ApiTags('Catálogo: administración')
@ApiAccesoAdministrativo()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'OPERATOR')
@Controller('administracion/rutas')
export class RutasAdminController {
  constructor(private readonly service: RutasService) {}
  @ApiOperation({
    summary: 'Lista las rutas del catálogo, incluidas las archivadas',
  })
  @Get()
  listar(@Query() consulta: ConsultaRutasAdminDto) {
    return this.service.listarAdmin(consulta);
  }
  @ApiOperation({ summary: 'Detalle de una ruta para editar' })
  @Get(':id')
  detalle(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.detalleAdmin(id);
  }
  @ApiOperation({ summary: 'Da de alta una ruta cargada a mano' })
  @Post()
  crear(@Body() datos: CrearRutaDto) {
    return this.service.crearAdmin(datos);
  }
  @ApiOperation({
    summary: 'Edita una ruta; la protege de las cargas automáticas',
  })
  @Patch(':id')
  editar(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() datos: EditarRutaDto,
  ) {
    return this.service.editarAdmin(id, datos);
  }
  @ApiOperation({ summary: 'Archiva una ruta' })
  @Delete(':id')
  @HttpCode(204)
  archivar(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.archivarAdmin(id);
  }
  @ApiOperation({ summary: 'Agrega una oferta (aerolínea) a la ruta' })
  @Post(':id/ofertas')
  crearOferta(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() datos: CrearOfertaRutaDto,
  ) {
    return this.service.crearOferta(id, datos);
  }
  @ApiOperation({ summary: 'Edita una oferta de la ruta' })
  @Patch(':id/ofertas/:ofertaId')
  editarOferta(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('ofertaId', new ParseUUIDPipe()) ofertaId: string,
    @Body() datos: EditarOfertaRutaDto,
  ) {
    return this.service.editarOferta(id, ofertaId, datos);
  }
  @ApiOperation({ summary: 'Archiva una oferta de la ruta' })
  @Delete(':id/ofertas/:ofertaId')
  @HttpCode(204)
  archivarOferta(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('ofertaId', new ParseUUIDPipe()) ofertaId: string,
  ) {
    return this.service.archivarOferta(id, ofertaId);
  }
}
