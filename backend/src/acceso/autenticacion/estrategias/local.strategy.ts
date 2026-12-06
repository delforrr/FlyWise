import { Strategy } from 'passport-local';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { AutenticacionService } from '../autenticacion.service.js';
import type { UsuarioDto } from '../../usuarios/dto/usuario.dto.js';

@Injectable()
export class LocalStrategy extends PassportStrategy(Strategy) {
  constructor(private authService: AutenticacionService) {
    super({ usernameField: 'correo' });
  }

  async validate(correo: string, password: string): Promise<UsuarioDto> {
    const user = await this.authService.validarUsuario(correo, password);
    if (!user) {
      throw new UnauthorizedException();
    }
    return user;
  }
}
