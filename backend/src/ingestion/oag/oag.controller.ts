import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { EjecutarOagDto } from './oag.dto.js';
import { JwtAuthGuard, RolesGuard, Roles } from '../../auth/auth.guard.js';
import { CurrentUser } from '../../users/decorators/current-user.decorator.js';
import type { UserDto } from '../../users/dto/user.dto.js';
import { OagService } from './oag.service.js';

@ApiTags('OAG mensual')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('administracion/oag')
export class OagController {
  // La configuración y la programación de OAG se editan desde Servicios.
  constructor(private readonly oag: OagService) {}

  @Post('ejecutar')
  ejecutar(@Body() dto: EjecutarOagDto, @CurrentUser() user: UserDto) {
    return this.oag.ejecutar(
      user.id,
      undefined,
      undefined,
      dto.autorizarCambioFuente,
    );
  }

  @Get('ejecuciones')
  ejecuciones() {
    return this.oag.ejecuciones();
  }

  @Post('ejecuciones/:id/reintentar')
  reintentar(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.oag.reintentar(id, user.id);
  }
}
