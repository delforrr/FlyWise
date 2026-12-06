import { ConfigService } from '@nestjs/config';
import { opcionesJwt } from './opciones-jwt.js';

describe('opcionesJwt', () => {
  it('usa JWT_EXPIRES_IN como vencimiento del token de acceso', () => {
    const opciones = opcionesJwt(
      new ConfigService({ JWT_SECRET: 's', JWT_EXPIRES_IN: '5m' }),
    );
    expect(opciones).toEqual({ secret: 's', signOptions: { expiresIn: '5m' } });
  });

  it('vence a los 15 minutos si JWT_EXPIRES_IN no está definida', () => {
    const opciones = opcionesJwt(new ConfigService({ JWT_SECRET: 's' }));
    expect(opciones.signOptions?.expiresIn).toBe('15m');
  });

  it('trata un valor numérico como segundos y no como milisegundos', () => {
    const opciones = opcionesJwt(
      new ConfigService({ JWT_SECRET: 's', JWT_EXPIRES_IN: '3600' }),
    );
    expect(opciones.signOptions?.expiresIn).toBe(3600);
  });
});
