import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { LoginRequestDto } from './dto/login-request.dto.js';
import { crearValidationPipe } from '../common/validation/validation-pipe.js';
import type { UserDto } from '../users/dto/user.dto.js';
import { firstValueFrom, isObservable } from 'rxjs';

@Injectable()
export class LocalAuthGuard extends AuthGuard('local') {
  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<{
      body?: Record<string, unknown>;
    }>();
    if (req.body && 'username' in req.body) {
      const { username, ...body } = req.body;
      req.body = { ...body, correo: body.correo ?? username };
    }
    // Passport runs before controller pipes, so validate credentials here.
    const credentials: unknown = await crearValidationPipe().transform(
      req.body,
      { type: 'body', metatype: LoginRequestDto },
    );
    req.body = credentials as Record<string, unknown>;
    const result = super.canActivate(context);
    return isObservable(result) ? firstValueFrom(result) : result;
  }
}

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {}

export type Rol = 'ADMIN' | 'OPERATOR';
export const ROLES_KEY = 'roles';

/** Declara qué roles pueden usar un handler; se combina con JwtAuthGuard y RolesGuard. */
export const Roles = (...roles: [Rol, ...Rol[]]) =>
  SetMetadata(ROLES_KEY, roles);

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Rol[] | undefined>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    // Falla cerrado: una ruta protegida sin @Roles es un error de configuración.
    if (!roles?.length)
      throw new ForbiddenException('La ruta no declara roles autorizados');
    const { user } = context.switchToHttp().getRequest<{ user?: UserDto }>();
    if (!user?.rol || !roles.includes(user.rol)) {
      throw new ForbiddenException(
        `Se requiere uno de los roles: ${roles.join(', ')}`,
      );
    }
    return true;
  }
}
