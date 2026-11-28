import { ForbiddenException } from '@nestjs/common';
import type { UserRole } from './interfaces/users.interface.js';

export type ActorUsuarios = { id: string; rol: UserRole };

/** Un ADMIN no borra la cuenta con la que opera; otro ADMIN debe hacerlo. */
export function exigirCuentaAjena(actor: ActorUsuarios, objetivoId: string) {
  if (actor.id === objetivoId)
    throw new ForbiddenException('No podés eliminar tu propia cuenta');
}
