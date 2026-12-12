import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { UsuarioDto } from '../../acceso/usuarios/dto/usuario.dto.js';
import { JwtAuthGuard } from '../../common/seguridad/jwt-auth.guard.js';
import { Roles } from '../../common/seguridad/roles.decorator.js';
import { RolesGuard } from '../../common/seguridad/roles.guard.js';
import { UsuarioActual } from '../../common/seguridad/usuario-actual.decorator.js';
import { ConsultaTramosDto } from '../../operaciones/otp/dto/consulta-tramos.dto.js';
import { TramosAnacBrasilRepository } from './infraestructura/tramos-anac-brasil.repository.js';
import { AnacBrasilService } from './anac-brasil.service.js';
import {
  ConsultaDescartesAnacBrasilDto,
  EjecucionAnacBrasilParams,
  EjecutarAnacBrasilDto,
} from './dto/anac-brasil.dto.js';
import {
  ApiAccesoAdministrativo,
  ApiCargaEnCurso,
} from '../../common/documentacion/respuestas-api.js';

@ApiTags('Fuente: ANAC Brasil')
@ApiAccesoAdministrativo()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('administracion/anac-brasil')
export class AnacBrasilController {
  constructor(
    private readonly anacBrasil: AnacBrasilService,
    private readonly tramos: TramosAnacBrasilRepository,
  ) {}

  @ApiOperation({ summary: 'Importa un mes finalizado del VRA de ANAC Brasil' })
  @ApiCargaEnCurso()
  @Post('ejecutar')
  ejecutar(
    @UsuarioActual() usuario: UsuarioDto,
    @Body() dto: EjecutarAnacBrasilDto,
  ) {
    return this.anacBrasil.ejecutar(dto.periodo, usuario.id);
  }

  @ApiOperation({
    summary: 'Estado de ANAC Brasil: última carga y último mes publicado',
  })
  @Get('estado')
  estado() {
    return this.anacBrasil.estado();
  }

  @ApiOperation({ summary: 'Cargas recientes de ANAC Brasil' })
  @Get('cargas')
  cargas() {
    return this.anacBrasil.cargas();
  }

  @ApiOperation({
    summary:
      'OTP-15, cancelación y demora de ANAC Brasil por tramo y aerolínea',
  })
  @Get('puntualidad')
  puntualidad(@Query() consulta: ConsultaTramosDto) {
    return this.tramos.tramos(consulta);
  }

  @ApiOperation({ summary: 'Filas descartadas de una carga de ANAC Brasil' })
  @Get('ejecuciones/:id/descartes')
  descartes(
    @Param() params: EjecucionAnacBrasilParams,
    @Query() query: ConsultaDescartesAnacBrasilDto,
  ) {
    return this.anacBrasil.descartes(params.id, query.intento);
  }

  @ApiOperation({ summary: 'Reintenta una carga fallida de ANAC Brasil' })
  @ApiCargaEnCurso()
  @Post('ejecuciones/:id/reintentar')
  reintentar(
    @Param() params: EjecucionAnacBrasilParams,
    @UsuarioActual() usuario: UsuarioDto,
  ) {
    return this.anacBrasil.reintentar(params.id, usuario.id);
  }
}
