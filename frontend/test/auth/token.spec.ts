import { describe, expect, it } from 'vitest';
import { tokenVigente } from '../../app/features/autenticacion/utils/token';

const jwt = (payload: object) => `cabecera.${btoa(JSON.stringify(payload)).replaceAll('+', '-').replaceAll('/', '_')}.firma`;
const AHORA = Date.UTC(2026, 10, 28, 12);

describe('tokenVigente', () => {
  it('acepta un token cuyo exp es posterior al momento actual', () => {
    expect(tokenVigente(jwt({ exp: AHORA / 1000 + 60 }), AHORA)).toBe(true);
  });

  it('rechaza tokens vencidos, sin exp o malformados', () => {
    for (const token of [jwt({ exp: AHORA / 1000 - 1 }), jwt({ sub: 'x' }), jwt({ exp: '9999999999' }), 'sin-puntos', 'a.@@@.b', '', null])
      expect(tokenVigente(token, AHORA)).toBe(false);
  });
});
