import { ExtractJwt, Strategy } from 'passport-jwt';
import { PassportStrategy } from '@nestjs/passport';
import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AutenticacionService } from '../autenticacion.service.js';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    private readonly authService: AutenticacionService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      audience: 'access',
      algorithms: ['HS256'],
      secretOrKey: configService.getOrThrow<string>('JWT_SECRET'),
      passReqToCallback: true,
    });
  }

  async validate(
    req: { headers?: { authorization?: string } },
    payload: {
      sub: string;
      sid?: string;
      correo: string;
      rol?: 'ADMIN' | 'OPERATOR';
    },
  ) {
    await this.exigirSesionVigente(req, payload.sid);
    if (typeof payload.sub !== 'string' || !payload.sub) {
      throw new UnauthorizedException('Token sin usuario válido');
    }
    try {
      return await this.authService.perfil(payload.sub);
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw new UnauthorizedException('La cuenta ya no existe');
      }
      throw error;
    }
  }

  /** Ni la sesión ni el token presentado pueden haber sido revocados. */
  private async exigirSesionVigente(
    req: { headers?: { authorization?: string } },
    sid: string | undefined,
  ) {
    if (sid && !(await this.authService.sesionActiva(sid))) {
      throw new UnauthorizedException('Sesión revocada.');
    }
    const token = req.headers?.authorization?.replace(/^Bearer\s+/i, '').trim();
    if (token && (await this.authService.tokenRevocado(token))) {
      throw new UnauthorizedException(
        'Sesión cerrada. El token ha sido revocado.',
      );
    }
  }
}
