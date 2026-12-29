import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { EjecutarOagDto } from './dto/oag.dto.js';
import { JwtAuthGuard } from '../../common/seguridad/jwt-auth.guard.js';
import { RolesGuard } from '../../common/seguridad/roles.guard.js';
import { Roles } from '../../common/seguridad/roles.decorator.js';
import { UsuarioActual } from '../../common/seguridad/usuario-actual.decorator.js';
import type { UsuarioDto } from '../../acceso/usuarios/dto/usuario.dto.js';
import { OagService } from './oag.service.js';
import { ConsultasOag } from './consultas-oag.service.js';
import { ConsultaTramosDto } from '../../operaciones/otp/dto/consulta-tramos.dto.js';
import { EstadoOagService } from './estado-oag.service.js';
import { ReanudacionOagService } from './reanudacion-oag.service.js';
import {
  ApiAccesoAdministrativo,
  ApiCargaEnCurso,
} from '../../common/documentacion/respuestas-api.js';

@ApiTags('Fuente: OAG')
@ApiAccesoAdministrativo()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('administracion/oag')
export class OagController {
  // La configuración y la programación de OAG se editan desde Servicios.
  constructor(
    private readonly oag: OagService,
    private readonly estado: EstadoOagService,
    private readonly consultas: ConsultasOag,
    private readonly reanudacion: ReanudacionOagService,
  ) {}

  @ApiOperation({
    summary:
      'OTP-15, cancelación y demora de OAG por tramo y aerolínea, del mes o año',
  })
  @Get('puntualidad')
  puntualidad(@Query() consulta: ConsultaTramosDto) {
    return this.consultas.puntualidad(consulta);
  }

  @ApiOperation({
    summary: 'Códigos de aerolínea que la última carga no reconoció',
  })
  @Get('sin-reconocer')
  sinReconocer() {
    return this.consultas.sinReconocer();
  }

  @ApiOperation({
    summary: 'Carga el mes y los tramos configurados en el servicio OAG',
  })
  @ApiCargaEnCurso()
  @Post('ejecutar')
  ejecutar(@Body() dto: EjecutarOagDto, @UsuarioActual() user: UsuarioDto) {
    return this.oag.ejecutar(user.id, {
      autorizarCambioFuente: dto.autorizarCambioFuente,
    });
  }

  @ApiOperation({
    summary: 'Estado de OAG: credencial, pausa del servicio y espera de cuota',
  })
  @Get('estado')
  obtenerEstado() {
    return this.estado.estado();
  }

  @ApiOperation({ summary: 'Lista las ejecuciones OAG recientes' })
  @Get('ejecuciones')
  ejecuciones() {
    return this.consultas.ejecuciones();
  }

  @ApiOperation({ summary: 'Reintenta una ejecución OAG fallida' })
  @ApiCargaEnCurso()
  @Post('ejecuciones/:id/reintentar')
  reintentar(
    @Param('id', ParseUUIDPipe) id: string,
    @UsuarioActual() user: UsuarioDto,
  ) {
    return this.oag.reintentar(id, user.id);
  }

  @ApiOperation({
    summary: 'Detiene una carga OAG activa y publica lo que ya leyó',
  })
  @Post('ejecuciones/:id/detener')
  detener(@Param('id', ParseUUIDPipe) id: string) {
    return this.reanudacion.detener(id);
  }
}
