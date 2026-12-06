import { vencimientoToken } from './vencimiento-token.js';

const jwt = (carga: unknown) =>
  `Bearer cabecera.${Buffer.from(JSON.stringify(carga)).toString('base64url')}.firma`;

describe('vencimientoToken', () => {
  it('lee el exp del token Bearer', () => {
    expect(vencimientoToken(jwt({ sub: 'u', exp: 1_800_000_000 }))).toEqual(
      new Date(1_800_000_000_000),
    );
  });

  it('devuelve null sin encabezado, sin exp o con una carga ilegible', () => {
    expect(vencimientoToken(undefined)).toBeNull();
    expect(vencimientoToken(jwt({ sub: 'u' }))).toBeNull();
    expect(vencimientoToken(jwt({ exp: 'mañana' }))).toBeNull();
    expect(vencimientoToken('Bearer a.%%%.c')).toBeNull();
    expect(vencimientoToken('Bearer sin-puntos')).toBeNull();
  });
});
