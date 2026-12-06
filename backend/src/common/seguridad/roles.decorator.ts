import { SetMetadata } from '@nestjs/common';
import type { Rol } from './rol.js';

export const ROLES_KEY = 'roles';

/** Declara qué roles pueden usar un handler; se combina con JwtAuthGuard y RolesGuard. */
export const Roles = (...roles: [Rol, ...Rol[]]) =>
  SetMetadata(ROLES_KEY, roles);
