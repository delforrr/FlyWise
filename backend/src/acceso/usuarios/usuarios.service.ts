import { timestampToDate } from '../../infraestructura/postgres/timestamp.js';
import {
  ConflictException,
  Injectable,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { hashearContrasena } from './contrasenas.js';
import type { Usuario } from './usuario.js';
import { ActualizarUsuarioDto } from './dto/actualizar-usuario.dto.js';
import { CrearUsuarioDto } from './dto/crear-usuario.dto.js';
import { UsuarioDto } from './dto/usuario.dto.js';
import { exigirCuentaAjena, type ActorUsuarios } from './politica-usuarios.js';
import {
  UsuariosRepository,
  type CambiosUsuario,
  type FilaUsuario,
} from './usuarios.repository.js';

@Injectable()
export class UsuariosService {
  private readonly logger = new Logger(UsuariosService.name);

  constructor(private readonly repository: UsuariosRepository) {}

  public async listar(): Promise<UsuarioDto[]> {
    const usuarios = await this.repository.listar();
    return usuarios.map((user) => this.aDto(user));
  }

  public async buscarPorId(id: string): Promise<UsuarioDto> {
    const usuario = await this.repository.buscarPorId(id);
    if (!usuario) throw new NotFoundException('El usuario no existe');
    return this.aDto(usuario);
  }

  public async crear(userDto: CrearUsuarioDto): Promise<UsuarioDto> {
    const normalizedEmail = userDto.correo.trim().toLowerCase();
    const hashContrasena = await hashearContrasena(userDto.password);
    try {
      const created = await this.repository.crear({
        correo: normalizedEmail,
        hashContrasena,
        rol: userDto.rol ?? 'OPERATOR',
      });
      this.logger.log(`Se creó el usuario con id ${created.id}`);
      return this.aDto(created);
    } catch (error) {
      this.traducirErrorPersistencia(error);
    }
  }

  public async actualizar(
    id: string,
    updateData: ActualizarUsuarioDto,
  ): Promise<UsuarioDto> {
    const data: CambiosUsuario = {};
    if (updateData.correo) data.correo = updateData.correo.trim().toLowerCase();
    if (updateData.password)
      data.hashContrasena = await hashearContrasena(updateData.password);
    if (updateData.rol) data.rol = updateData.rol;
    try {
      const cambio = await this.repository.actualizar(id, data);
      if (cambio.resultado !== 'ok') this.rechazarCambio(cambio.resultado);
      this.logger.log(`Usuario con id ${id} actualizado`);
      return this.aDto(cambio.usuario);
    } catch (error) {
      this.traducirErrorPersistencia(error);
    }
  }

  public async eliminar(id: string, actor: ActorUsuarios): Promise<void> {
    exigirCuentaAjena(actor, id);
    try {
      const resultado = await this.repository.eliminar(id);
      if (resultado !== 'ok') this.rechazarCambio(resultado);
      this.logger.log(`Se eliminó el usuario con id ${id}`);
    } catch (error) {
      this.traducirErrorPersistencia(error);
    }
  }

  /** Reemplaza el hash sin otros efectos: se usa al subir el costo de bcrypt. */
  public async renovarHash(id: string, contrasena: string): Promise<void> {
    await this.repository.actualizar(id, {
      hashContrasena: await hashearContrasena(contrasena),
    });
  }

  public buscarPorCorreo(correo: string): Promise<Usuario | null> {
    return this.repository.buscarPorCorreo(correo.trim().toLowerCase());
  }

  private rechazarCambio(resultado: 'inexistente' | 'ultimo-admin'): never {
    if (resultado === 'inexistente')
      throw new NotFoundException('El usuario no existe');
    throw new ConflictException('Debe quedar al menos una cuenta ADMIN');
  }

  private aDto(user: FilaUsuario): UsuarioDto {
    return { ...user, creadoEn: timestampToDate(user.creadoEn) };
  }

  private traducirErrorPersistencia(error: unknown): never {
    if (error instanceof Error) {
      if ('sqlState' in error && error.sqlState === '23505') {
        throw new ConflictException('El correo ya está en uso');
      }
      if ('code' in error && error.code === 'RUNTIME.NO_ROWS') {
        throw new NotFoundException('El usuario no existe');
      }
    }
    throw error;
  }
}
