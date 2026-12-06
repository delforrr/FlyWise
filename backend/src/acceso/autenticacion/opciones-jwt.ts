import type { JwtModuleOptions } from '@nestjs/jwt';

/** Lectura mínima de configuración que necesita JwtModule. */
interface LectorConfiguracion {
  get<T = string>(clave: string): T | undefined;
}

/**
 * jsonwebtoken interpreta una cadena numérica ("3600") como milisegundos, no segundos:
 * un número solo se trata como segundos, igual que en `expiresIn: ttl` del refresco.
 */
function vencimiento(valor: string): number | string {
  return /^\d+$/.test(valor) ? Number(valor) : valor;
}

/**
 * Opciones de JwtModule. El vencimiento por defecto rige el token de acceso, que es
 * corto (15m) porque la sesión se prolonga con el refresco rotativo; el refresco fija
 * su propio vencimiento al firmar.
 */
export function opcionesJwt(config: LectorConfiguracion): JwtModuleOptions {
  return {
    secret: config.get<string>('JWT_SECRET'),
    signOptions: {
      expiresIn: vencimiento(
        config.get<string>('JWT_EXPIRES_IN') ?? '15m',
      ) as NonNullable<JwtModuleOptions['signOptions']>['expiresIn'],
    },
  };
}
