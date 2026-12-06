import { ExecutionContext, Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { firstValueFrom, isObservable } from 'rxjs';
import { crearValidationPipe } from '../../common/validacion/validation-pipe.js';
import { IniciarSesionDto } from './dto/iniciar-sesion.dto.js';

@Injectable()
export class LocalAuthGuard extends AuthGuard('local') {
  override async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<{
      body?: Record<string, unknown>;
    }>();
    if (req.body && 'username' in req.body) {
      const { username, ...body } = req.body;
      req.body = { ...body, correo: body.correo ?? username };
    }
    // Passport corre antes que los pipes del controller: las credenciales se validan aquí.
    const credentials: unknown = await crearValidationPipe().transform(
      req.body,
      { type: 'body', metatype: IniciarSesionDto },
    );
    req.body = credentials as Record<string, unknown>;
    const result = super.canActivate(context);
    return isObservable(result) ? firstValueFrom(result) : result;
  }
}
