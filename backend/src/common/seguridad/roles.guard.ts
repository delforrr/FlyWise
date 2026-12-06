import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Rol } from './rol.js';
import { ROLES_KEY } from './roles.decorator.js';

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
    const { user } = context
      .switchToHttp()
      .getRequest<{ user?: { rol?: Rol } }>();
    if (!user?.rol || !roles.includes(user.rol)) {
      throw new ForbiddenException(
        `Se requiere uno de los roles: ${roles.join(', ')}`,
      );
    }
    return true;
  }
}
