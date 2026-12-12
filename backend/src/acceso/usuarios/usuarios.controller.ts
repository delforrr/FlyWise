import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { UsuariosService } from './usuarios.service.js';
import { UsuarioActual } from '../../common/seguridad/usuario-actual.decorator.js';
import type { ActorUsuarios } from './politica-usuarios.js';
import { type UsuarioDto } from './dto/usuario.dto.js';
import { CrearUsuarioDto } from './dto/crear-usuario.dto.js';
import { ActualizarUsuarioDto } from './dto/actualizar-usuario.dto.js';
import {
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { RolesGuard } from '../../common/seguridad/roles.guard.js';
import { Roles } from '../../common/seguridad/roles.decorator.js';
import { JwtAuthGuard } from '../../common/seguridad/jwt-auth.guard.js';
import { ApiAccesoAdministrativo } from '../../common/documentacion/respuestas-api.js';

@ApiTags('Usuarios')
@ApiResponse({
  status: 403,
  description: 'Se requiere el rol ADMIN',
})
@ApiAccesoAdministrativo()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('usuarios')
export class UsuariosController {
  constructor(private readonly userService: UsuariosService) {}

  @Get()
  @ApiOperation({
    summary: 'Obtiene el listado completo de usuarios registrados',
  })
  @ApiResponse({
    status: 200,
    description: 'Lista de todos los usuarios registrados en el sistema',
  })
  @ApiResponse({
    status: 401,
    description: 'No autorizado - Token JWT no provisto o expirado',
  })
  async listar(): Promise<UsuarioDto[]> {
    return this.userService.listar();
  }

  @Get('/:id')
  @ApiOperation({
    summary: 'Obtiene el detalle de un usuario por su identificador UUID',
  })
  @ApiParam({
    name: 'id',
    required: true,
    type: String,
    description: 'Identificador único del usuario (UUID)',
  })
  @ApiResponse({
    status: 200,
    description: 'Datos del usuario solicitado',
  })
  @ApiResponse({
    status: 404,
    description: 'Usuario no encontrado',
  })
  @ApiResponse({
    status: 401,
    description: 'No autorizado - Token JWT no provisto o expirado',
  })
  async buscarPorId(
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<UsuarioDto> {
    return this.userService.buscarPorId(id);
  }

  @Post()
  @ApiOperation({ summary: 'Crea un nuevo usuario de forma administrativa' })
  @ApiBody({
    type: CrearUsuarioDto,
  })
  @ApiResponse({
    status: 201,
    description: 'Usuario creado exitosamente',
  })
  @ApiResponse({
    status: 409,
    description: 'Conflicto: ya existe un usuario con el correo provisto',
  })
  @ApiResponse({
    status: 401,
    description: 'No autorizado - Token JWT no provisto o expirado',
  })
  async crear(@Body() createUserDto: CrearUsuarioDto): Promise<UsuarioDto> {
    return this.userService.crear(createUserDto);
  }

  @Patch('/:id')
  @ApiOperation({ summary: 'Actualiza los datos de un usuario existente' })
  @ApiParam({
    name: 'id',
    required: true,
    type: String,
    description: 'Identificador único del usuario (UUID)',
  })
  @ApiBody({ type: ActualizarUsuarioDto })
  @ApiResponse({
    status: 200,
    description: 'Usuario actualizado exitosamente',
  })
  @ApiResponse({
    status: 404,
    description: 'Usuario no encontrado',
  })
  @ApiResponse({
    status: 401,
    description: 'No autorizado - Token JWT no provisto o expirado',
  })
  async actualizar(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() updateUserDto: ActualizarUsuarioDto,
  ): Promise<UsuarioDto> {
    return this.userService.actualizar(id, updateUserDto);
  }

  @Delete('/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Elimina un usuario del sistema' })
  @ApiParam({
    name: 'id',
    required: true,
    type: String,
    description: 'Identificador único del usuario (UUID)',
  })
  @ApiResponse({
    status: 204,
    description: 'Usuario eliminado exitosamente',
  })
  @ApiResponse({
    status: 404,
    description: 'Usuario no encontrado',
  })
  @ApiResponse({
    status: 401,
    description: 'No autorizado - Token JWT no provisto o expirado',
  })
  async eliminar(
    @Param('id', new ParseUUIDPipe()) id: string,
    @UsuarioActual() actor: ActorUsuarios,
  ): Promise<void> {
    await this.userService.eliminar(id, actor);
  }
}
