import { randomUUID } from 'node:crypto';
import { SesionesRefrescoService } from './sesiones-refresco.service.js';
import {
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
  ServiceUnavailableException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { UsuariosService } from '../usuarios/usuarios.service.js';
import { compararSinCuenta, requiereRehash } from '../usuarios/contrasenas.js';
import { JwtService } from '@nestjs/jwt';
import { RedisService } from '../../infraestructura/redis/redis.service.js';
import { timestampToDate } from '../../infraestructura/postgres/timestamp.js';
import { UsuarioDto } from '../usuarios/dto/usuario.dto.js';

@Injectable()
export class AutenticacionService {
  private readonly logger = new Logger(AutenticacionService.name);

  constructor(
    private readonly usersService: UsuariosService,
    private readonly jwtService: JwtService,
    private readonly redisService: RedisService,
    private readonly sessions: SesionesRefrescoService,
  ) {}

  async validarUsuario(
    correo: string,
    pass: string,
  ): Promise<UsuarioDto | null> {
    const user = await this.usersService.buscarPorCorreo(correo);
    if (!user) {
      await compararSinCuenta(pass);
      return null;
    }

    const isMatch = await bcrypt.compare(pass, user.hashContrasena);
    if (isMatch) {
      if (requiereRehash(user.hashContrasena))
        await this.renovarHash(user.id, pass);
      return {
        id: user.id,
        correo: user.correo,
        rol: user.rol,
        creadoEn: timestampToDate(user.creadoEn),
      };
    }

    return null;
  }

  /** Un fallo al renovar no impide entrar: el hash anterior sigue siendo válido. */
  private async renovarHash(id: string, contrasena: string) {
    try {
      await this.usersService.renovarHash(id, contrasena);
    } catch (error) {
      this.logger.warn(
        `No se pudo renovar el hash del usuario ${id}: ${(error as Error).message}`,
      );
    }
  }

  emitirAcceso(user: UsuarioDto, sessionId?: string) {
    const payload = {
      sub: user.id,
      correo: user.correo,
      rol: user.rol,
      ...(sessionId ? { sid: sessionId } : {}),
    };
    const token = this.jwtService.sign(payload, {
      // El vencimiento lo fija JwtModule con JWT_EXPIRES_IN (por defecto 15m): el acceso
      // es corto porque la sesión se prolonga con el refresco rotativo.
      audience: 'access',
      jwtid: randomUUID(),
    });
    return {
      accessToken: token,
      access_token: token,
      token_type: 'bearer',
      user: {
        id: user.id,
        correo: user.correo,
        rol: user.rol,
      },
    };
  }

  async perfil(userId: string): Promise<UsuarioDto> {
    return this.usersService.buscarPorId(userId);
  }

  async crearSesion(
    user: UsuarioDto,
    remember: boolean,
    previousToken?: string,
  ) {
    await this.sessions.revoke(previousToken);
    const session = await this.sessions.crear(user.id, remember);
    this.logger.log(`Sesión iniciada por el usuario ${user.id}`);
    return { ...session, response: this.emitirAcceso(user, session.sessionId) };
  }

  async sesion(token?: string) {
    const payload = await this.sessions.inspect(token);
    try {
      return await this.perfil(payload.sub);
    } catch (cause: unknown) {
      if (cause instanceof NotFoundException)
        throw new UnauthorizedException('La cuenta ya no existe.');
      throw cause;
    }
  }

  async refrescar(token?: string) {
    const payload = await this.sessions.inspect(token, true);
    let user: UsuarioDto;
    try {
      user = await this.perfil(payload.sub);
    } catch (cause: unknown) {
      if (cause instanceof NotFoundException) {
        await this.sessions.revoke(token);
        throw new UnauthorizedException('La cuenta ya no existe.');
      }
      throw cause;
    }
    const session = await this.sessions.rotate(token);
    return { ...session, response: this.emitirAcceso(user, session.sessionId) };
  }

  async cerrarSesion(token?: string, refreshToken?: string): Promise<void> {
    await this.sessions.revoke(refreshToken);
    if (!token) return;
    let payload: { sid?: string; exp?: number };
    try {
      payload = this.jwtService.verify(token, {
        audience: 'access',
        algorithms: ['HS256'],
        ignoreExpiration: true,
      });
    } catch {
      return;
    }
    if (payload.sid) {
      await this.sessions.revokeId(payload.sid);
      return;
    }
    const ttl = (payload.exp ?? 0) - Math.floor(Date.now() / 1000);
    try {
      if (ttl > 0)
        await this.redisService.set(`blacklist:${token}`, 'revoked', ttl);
    } catch {
      throw new ServiceUnavailableException('No se pudo revocar la sesión');
    }
    this.logger.log('Sesión revocada.');
  }

  async tokenRevocado(token: string): Promise<boolean> {
    try {
      return Boolean(await this.redisService.get(`blacklist:${token}`));
    } catch {
      throw new ServiceUnavailableException('No se pudo verificar la sesión');
    }
  }

  async sesionActiva(sessionId: string): Promise<boolean> {
    return this.sessions.isActive(sessionId);
  }
}
