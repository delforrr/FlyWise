import {
  Body,
  ConflictException,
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
import { RolesGuard } from '../../common/seguridad/roles.guard.js';
import { Roles } from '../../common/seguridad/roles.decorator.js';
import { JwtAuthGuard } from '../../common/seguridad/jwt-auth.guard.js';
import { UsuarioActual } from '../../common/seguridad/usuario-actual.decorator.js';
import type { UsuarioDto } from '../../acceso/usuarios/dto/usuario.dto.js';
import { AnacService } from './anac.service.js';
import {
  ConfiguracionAnacDto,
  ConsultaActividadDto,
  ConsultaCorrespondenciasDto,
  CorrespondenciaAnacDto,
  OpcionesActividadDto,
  PeriodoAnacDto,
  RechazoCodigoAnacDto,
  RechazoPendientesAnacDto,
} from './dto/anac.dto.js';
import { RechazosAnacRepository } from './infraestructura/correspondencias.repository.js';
import { ConsultaMuestrasDto } from '../../common/dto/consulta-muestras.dto.js';
import {
  ApiAccesoAdministrativo,
  ApiCargaEnCurso,
} from '../../common/documentacion/respuestas-api.js';

@ApiTags('Fuente: ANAC Argentina')
@ApiAccesoAdministrativo()
@ApiResponse({ status: 403, description: 'Se requiere ADMIN' })
@ApiResponse({ status: 400, description: 'Parámetros o fuente inválidos' })
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('administracion/actividad-anac')
export class AnacController {
  constructor(
    private readonly service: AnacService,
    private readonly rechazos: RechazosAnacRepository,
  ) {}
  @Get()
  @ApiOperation({
    summary: 'Movimientos observados del mes publicado, con filtros',
  })
  consultar(@Query() dto: ConsultaActividadDto) {
    return this.service.consultar(dto);
  }
  @Get('conectividad')
  @ApiOperation({
    summary:
      'Tramos observados desde despegues; no duplica aterrizajes ni cuenta vuelos únicos',
  })
  conectividad(@Query() dto: ConsultaActividadDto) {
    return this.service.consultar(dto, true);
  }
  @Get('opciones')
  @ApiOperation({
    summary: 'Meses publicados, clasificaciones y calidades para los filtros',
  })
  opciones(@Query() dto: OpcionesActividadDto) {
    return this.service.opciones(dto.periodo);
  }
  @Get('configuracion')
  @ApiOperation({
    summary: 'Consulta ficha anual, pausa y programación mensual UTC',
  })
  configuracion() {
    return this.service.configuracion();
  }
  @Patch('configuracion')
  @ApiOperation({ summary: 'Configura ficha anual y programación mensual UTC' })
  configurar(@Body() dto: ConfiguracionAnacDto) {
    return this.service.guardarConfiguracion(dto);
  }
  @ApiCargaEnCurso()
  @Post('ejecutar')
  @ApiOperation({
    summary: 'Encola un mes seleccionado, sin backfill histórico',
  })
  ejecutar(@Body() dto: PeriodoAnacDto, @UsuarioActual() user: UsuarioDto) {
    return this.service.ejecutar(dto.periodo, user.id);
  }
  @Get('estado')
  @ApiOperation({
    summary: 'Pausa, última carga (con causa de fallo) y último mes publicado',
  })
  estado() {
    return this.service.estado();
  }
  @Get('ejecuciones')
  @ApiOperation({
    summary: 'Últimas 20 cargas con contadores, causa de fallo y vigencia',
  })
  ejecuciones() {
    return this.service.ejecuciones();
  }
  @Get('ejecuciones/:id/muestras')
  @ApiOperation({
    summary:
      'Hasta 100 rechazos del intento solicitado, incluido un intento anterior',
  })
  muestras(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() dto: ConsultaMuestrasDto,
  ) {
    return this.service.muestras(id, dto.intento);
  }
  @ApiCargaEnCurso()
  @Post('ejecuciones/:id/reintentar')
  @ApiOperation({
    summary: 'Crea otra ejecución con el mismo mes y ficha de origen',
  })
  reintentar(
    @Param('id', ParseUUIDPipe) id: string,
    @UsuarioActual() user: UsuarioDto,
  ) {
    return this.service.reintentar(id, user.id);
  }
  @Get('revisiones')
  @ApiOperation({
    summary: 'Revisiones del mes, estado de publicación y checksum de origen',
  })
  revisiones(@Query() dto: PeriodoAnacDto) {
    return this.service.revisiones(dto.periodo);
  }
  @Get('correspondencias')
  @ApiOperation({
    summary:
      'Códigos del mes con su vínculo y movimientos, de mayor a menor tráfico',
  })
  correspondencias(@Query() dto: ConsultaCorrespondenciasDto) {
    return this.service.correspondencias(dto);
  }
  @Patch('correspondencias/rechazar-todo')
  @ApiOperation({ summary: 'Rechaza todos los códigos pendientes del mes' })
  async rechazarTodo(@Body() dto: RechazoPendientesAnacDto) {
    return { rechazadas: await this.rechazos.rechazarPendientes(dto.periodo) };
  }
  @Patch('correspondencias/rechazo')
  @ApiOperation({ summary: 'Rechaza o restaura un código sin vincular' })
  async rechazar(@Body() dto: RechazoCodigoAnacDto) {
    if (!(await this.rechazos.cambiarRechazo(dto.codigo, dto.rechazado)))
      throw new ConflictException('Código inexistente o ya vinculado');
    return dto;
  }
  @Patch('correspondencias')
  @ApiOperation({
    summary: 'Vincula explícitamente un código ANAC a un aeropuerto',
  })
  resolver(@Body() dto: CorrespondenciaAnacDto) {
    return this.service.resolver(dto);
  }
}
