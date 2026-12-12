import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/seguridad/jwt-auth.guard.js';
import { RolesGuard } from '../../common/seguridad/roles.guard.js';
import { Roles } from '../../common/seguridad/roles.decorator.js';
import { UsuarioActual } from '../../common/seguridad/usuario-actual.decorator.js';
import type { UsuarioDto } from '../../acceso/usuarios/dto/usuario.dto.js';
import { ConsultaTramosDto } from '../../operaciones/otp/dto/consulta-tramos.dto.js';
import { BtsService } from './bts.service.js';
import { ListadoBts } from './listado-bts.service.js';
import {
  ConsultaBtsDto,
  ConsultaDescartesBtsDto,
  CorrespondenciaBtsDto,
  EjecucionBtsParams,
  EjecutarBtsDto,
  RechazoCorrespondenciaBtsDto,
  RechazoPendientesBtsDto,
} from './dto/bts.dto.js';
import {
  ApiAccesoAdministrativo,
  ApiCargaEnCurso,
} from '../../common/documentacion/respuestas-api.js';

@ApiTags('Fuente: BTS')
@ApiAccesoAdministrativo()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('administracion/bts')
export class BtsController {
  constructor(
    private readonly bts: BtsService,
    private readonly listado: ListadoBts,
  ) {}
  @ApiOperation({ summary: 'Importa un mes cerrado de BTS' })
  @ApiCargaEnCurso()
  @Post('ejecutar')
  ejecutar(@UsuarioActual() usuario: UsuarioDto, @Body() dto: EjecutarBtsDto) {
    return this.bts.ejecutar(
      dto.periodo,
      usuario.id,
      dto.autorizarCambioFuente,
    );
  }
  @ApiOperation({
    summary: 'Estado de BTS: última carga y último mes publicado',
  })
  @Get('estado')
  estado() {
    return this.listado.estado();
  }
  @ApiOperation({ summary: 'Lista las cargas recientes para el panel de BTS' })
  @Get('cargas')
  cargas() {
    return this.listado.cargas();
  }
  @ApiOperation({ summary: 'Informa la cobertura publicada por mes' })
  @Get('cobertura')
  cobertura() {
    return this.bts.cobertura();
  }
  @ApiOperation({
    summary:
      'OTP-15, cancelación y demora de BTS por tramo y aerolínea, del mes o año',
  })
  @Get('puntualidad')
  puntualidad(@Query() consulta: ConsultaTramosDto) {
    return this.bts.tramos(consulta);
  }
  @ApiOperation({ summary: 'Lista las identidades BTS sin correspondencia' })
  @Get('correspondencias')
  pendientes(@Query() dto: ConsultaBtsDto) {
    return this.bts.pendientes(dto);
  }
  @ApiOperation({
    summary: 'Rechaza todas las identidades BTS pendientes del tipo',
  })
  @Patch('correspondencias/rechazar-todo')
  rechazarTodo(@Body() dto: RechazoPendientesBtsDto) {
    return this.bts.rechazarTodo(dto);
  }
  @ApiOperation({
    summary: 'Rechaza o restaura una identidad BTS sin vincular',
  })
  @Patch('correspondencias/rechazo')
  rechazar(@Body() dto: RechazoCorrespondenciaBtsDto) {
    return this.bts.rechazar(dto);
  }
  @ApiOperation({ summary: 'Asocia una identidad BTS con el catálogo' })
  @Patch('correspondencias')
  resolver(@Body() dto: CorrespondenciaBtsDto) {
    return this.bts.resolver(dto);
  }
  @ApiOperation({ summary: 'Lista las ejecuciones BTS recientes' })
  @Get('ejecuciones')
  ejecuciones() {
    return this.bts.ejecuciones();
  }
  @ApiOperation({ summary: 'Muestra las filas descartadas de una ejecución' })
  @Get('ejecuciones/:id/descartes')
  descartes(
    @Param() params: EjecucionBtsParams,
    @Query() query: ConsultaDescartesBtsDto,
  ) {
    return this.bts.descartes(params.id, query.intento);
  }
  @ApiOperation({ summary: 'Reintenta una ejecución BTS fallida' })
  @ApiCargaEnCurso()
  @Post('ejecuciones/:id/reintentar')
  reintentar(
    @Param() params: EjecucionBtsParams,
    @UsuarioActual() usuario: UsuarioDto,
  ) {
    return this.bts.reintentar(params.id, usuario.id);
  }
}
