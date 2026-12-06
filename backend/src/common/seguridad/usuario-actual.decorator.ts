import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/** Usuario que JwtStrategy dejó en la petición; el handler declara su tipo concreto. */
export const UsuarioActual = createParamDecorator(
  (_data: unknown, context: ExecutionContext): unknown =>
    context.switchToHttp().getRequest<{ user?: unknown }>().user,
);
