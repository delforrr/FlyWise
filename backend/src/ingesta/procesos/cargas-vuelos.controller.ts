import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RolesGuard } from '../../common/seguridad/roles.guard.js';
import { Roles } from '../../common/seguridad/roles.decorator.js';
import { JwtAuthGuard } from '../../common/seguridad/jwt-auth.guard.js';
import {
  CARGAS_VUELOS,
  type CargasVuelos,
} from '../aplicacion/carga-vuelos.js';
import { CargarVuelosDto } from './dto/cargar-vuelos.dto.js';
import { periodosCerradosMapa } from '../../operaciones/dominio/periodos.js';
import { UsuarioActual } from '../../common/seguridad/usuario-actual.decorator.js';
import type { UsuarioDto } from '../../acceso/usuarios/dto/usuario.dto.js';
import { ApiAccesoAdministrativo } from '../../common/documentacion/respuestas-api.js';

@ApiTags('Ingesta')
@ApiAccesoAdministrativo()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('administracion/cargas-vuelos')
export class CargasVuelosController {
  constructor(@Inject(CARGAS_VUELOS) private readonly cargas: CargasVuelos) {}

  @ApiOperation({ summary: 'Informa las opciones de carga de vuelos' })
  @Get()
  async opciones() {
    return {
      ultimoMesCerrado: periodosCerradosMapa()[0],
      coberturaMensual: this.cargas.coberturaMensual,
      ultimoMesMensual: await this.cargas.ultimoPeriodoMensual(),
    };
  }

  @ApiOperation({ summary: 'Carga vuelos de un mes o de un tramo' })
  @Post()
  async ejecutar(
    @Body() dto: CargarVuelosDto,
    @UsuarioActual() user: UsuarioDto,
  ) {
    const { alcance, origenId, destinoId } = dto;
    if (alcance === 'mensual') {
      if (origenId != null || destinoId != null)
        throw new BadRequestException(
          'La carga mensual utiliza toda la cobertura disponible',
        );
      // Sin mes elegido, la carga mensual toma el último que la fuente ya publicó.
      const periodo =
        dto.periodo ??
        (await this.cargas.ultimoPeriodoMensual()) ??
        periodosCerradosMapa()[0];
      return {
        ...(await this.cargas.mensual({ alcance, periodo }, user.id)),
        periodo,
      };
    }
    const periodo = dto.periodo ?? periodosCerradosMapa()[0];
    if (!origenId || !destinoId || origenId === destinoId)
      throw new BadRequestException('Seleccioná dos aeropuertos distintos');
    return {
      ...(await this.cargas.tramo(
        { alcance, periodo, origenId, destinoId },
        user.id,
      )),
      periodo,
    };
  }
}
