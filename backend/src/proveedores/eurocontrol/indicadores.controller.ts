import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/seguridad/jwt-auth.guard.js';
import { RolesGuard } from '../../common/seguridad/roles.guard.js';
import { Roles } from '../../common/seguridad/roles.decorator.js';
import { UsuarioActual } from '../../common/seguridad/usuario-actual.decorator.js';
import type { UsuarioDto } from '../../acceso/usuarios/dto/usuario.dto.js';
import { EurocontrolService } from './eurocontrol.service.js';
import {
  ConsultaIndicadoresDto,
  ProductoEurocontrolDto,
  ProgramacionEurocontrolDto,
} from './dto/indicadores.dto.js';
import {
  ApiAccesoAdministrativo,
  ApiCargaEnCurso,
} from '../../common/documentacion/respuestas-api.js';
@ApiTags('Fuente: EUROCONTROL')
@ApiAccesoAdministrativo()
@ApiResponse({ status: 403, description: 'Se requiere ADMIN' })
@ApiResponse({
  status: 400,
  description: 'Filtro, producto o programación inválidos',
})
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('administracion/indicadores/eurocontrol')
export class IndicadoresController {
  constructor(private readonly service: EurocontrolService) {}
  @Get()
  @ApiOperation({
    summary:
      'Consulta indicadores nativos, contadores, metodología y aviso, sin recomposición de OTP FlyWise',
  })
  listar(@Query() query: ConsultaIndicadoresDto) {
    return this.service.listar(query);
  }
  @Get('fuentes')
  @ApiOperation({
    summary:
      'Consulta programación mensual UTC y última ejecución de ambos XLSX oficiales',
  })
  fuentes() {
    return this.service.fuentes();
  }
  @Get('estado')
  @ApiOperation({ summary: 'Pausa de los productos y última carga' })
  estado() {
    return this.service.estado();
  }
  @Get('ejecuciones')
  @ApiOperation({
    summary: 'Cargas recientes de ambos productos, con causa de fallo',
  })
  ejecuciones() {
    return this.service.ejecucionesRecientes();
  }
  @Get('sin-correspondencia')
  @ApiOperation({
    summary: 'Códigos OACI publicados que no están en el catálogo',
  })
  sinCorrespondencia() {
    return this.service.sinCorrespondencia();
  }
  @Get('instantaneas')
  @ApiOperation({
    summary: 'Lista snapshots completos para consultar revisiones históricas',
  })
  instantaneas(@Query() query: ConsultaIndicadoresDto) {
    return this.service.instantaneas(query);
  }
  @Patch('fuentes/:producto')
  @ApiOperation({
    summary: 'Edita nombre, pausa, cron y zona horaria de las cargas mensuales',
  })
  actualizarProgramacion(
    @Param() params: ProductoEurocontrolDto,
    @Body() dto: ProgramacionEurocontrolDto,
  ) {
    return this.service.actualizarProgramacion(params.producto, dto);
  }
  @ApiCargaEnCurso()
  @Post('fuentes/:producto/ejecutar')
  @ApiOperation({
    summary:
      'Encola una descarga completa con hasta dos reintentos automáticos',
  })
  ejecutar(
    @Param() params: ProductoEurocontrolDto,
    @UsuarioActual() user: UsuarioDto,
  ) {
    return this.service.encolar(params.producto, user.id);
  }
  @ApiCargaEnCurso()
  @Post('ejecuciones/:id/reintentar')
  @ApiOperation({ summary: 'Solicita otra ejecución de una carga fallida' })
  reintentar(
    @Param('id', new ParseUUIDPipe()) id: string,
    @UsuarioActual() user: UsuarioDto,
  ) {
    return this.service.reintentar(id, user.id);
  }
}
