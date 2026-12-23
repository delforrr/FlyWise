import { Body, Controller, Get, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/seguridad/jwt-auth.guard.js';
import { RolesGuard } from '../../common/seguridad/roles.guard.js';
import { Roles } from '../../common/seguridad/roles.decorator.js';
import { UsuarioActual } from '../../common/seguridad/usuario-actual.decorator.js';
import type { UsuarioDto } from '../../acceso/usuarios/dto/usuario.dto.js';
import { ConsumoOagService } from './consumo-oag.service.js';
import { ConsumoOagDto } from './dto/oag.dto.js';
import { CampaniaOag } from './campania-oag.service.js';
import { SeguimientoOagService } from './seguimiento-oag.service.js';
import {
  ApiAccesoAdministrativo,
  ApiCargaEnCurso,
} from '../../common/documentacion/respuestas-api.js';

/** Plan mensual de OAG: presupuesto de llamadas, cobertura del mes y avance de la carga. */
@ApiTags('Fuente: OAG')
@ApiAccesoAdministrativo()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('administracion/oag')
export class PlanMensualOagController {
  constructor(
    private readonly consumo: ConsumoOagService,
    private readonly campania: CampaniaOag,
    private readonly seguimiento: SeguimientoOagService,
  ) {}

  @ApiOperation({
    summary: 'Llamadas a OAG usadas y restantes en el mes calendario UTC',
  })
  @Get('consumo')
  leerConsumo() {
    return this.consumo.leer();
  }

  @ApiOperation({
    summary:
      'Corrige las llamadas ya usadas en el mes (p. ej. fuera del sistema)',
  })
  @Patch('consumo')
  fijarConsumo(@Body() dto: ConsumoOagDto) {
    return this.consumo.fijar(dto.usadas);
  }

  @ApiOperation({
    summary:
      'Carga mensual del último mes cerrado: rutas cubiertas, sin datos y llamadas restantes',
  })
  @Get('campania')
  resumen() {
    return this.campania.resumen();
  }

  @ApiOperation({
    summary:
      'Abre una tanda de 30 minutos con las rutas que faltan del último mes cerrado',
  })
  @ApiCargaEnCurso()
  @Post('campania')
  importar(@UsuarioActual() user: UsuarioDto) {
    return this.campania.importar(user.id);
  }

  @ApiOperation({
    summary:
      'Avance de la última carga: cuota, estado por tramo, aerolíneas y tiempo restante',
  })
  @Get('progreso')
  progreso() {
    return this.seguimiento.leer();
  }
}
