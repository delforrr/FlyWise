import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/seguridad/jwt-auth.guard.js';
import { RolesGuard } from '../../common/seguridad/roles.guard.js';
import { Roles } from '../../common/seguridad/roles.decorator.js';
import {
  ConsultaIdentidadesDto,
  IdentidadParams,
  RechazoIdentidadDto,
  ResolverIdentidadDto,
} from './dto/identidades.dto.js';
import { IdentidadesOurAirportsRepository } from './infraestructura/identidades-ourairports.repository.js';
import { ApiAccesoAdministrativo } from '../../common/documentacion/respuestas-api.js';

@ApiTags('Fuentes: correspondencias')
@ApiAccesoAdministrativo()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('administracion/fuentes/identidades')
export class IdentidadesController {
  constructor(private readonly identidades: IdentidadesOurAirportsRepository) {}
  @ApiOperation({
    summary: 'Lista los identificadores de OurAirports sin aeropuerto asignado',
  })
  @Get()
  async pending(@Query() query: ConsultaIdentidadesDto) {
    const { datos, total } = await this.identidades.pendientes(query);
    return { datos, total, pagina: query.pagina, limite: query.limite };
  }
  @ApiOperation({ summary: 'Rechaza todos los identificadores pendientes' })
  @Patch('rechazar-todo')
  async rechazarTodo() {
    const rechazadas = await this.identidades.rechazarTodas();
    return { rechazadas };
  }
  @ApiOperation({ summary: 'Marca o desmarca un identificador como rechazado' })
  @Patch(':fuente/:identificador/rechazo')
  rechazar(@Param() params: IdentidadParams, @Body() dto: RechazoIdentidadDto) {
    return this.identidades.cambiarRechazo(params, dto.rechazado);
  }
  @ApiOperation({
    summary: 'Asigna un aeropuerto del catálogo a un identificador',
  })
  @Patch(':fuente/:identificador')
  resolve(@Param() params: IdentidadParams, @Body() dto: ResolverIdentidadDto) {
    return this.identidades.resolver(params, dto.aeropuertoId);
  }
}
