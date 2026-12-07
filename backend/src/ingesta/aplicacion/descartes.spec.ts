import { descarteExcesivo } from './descartes.js';

describe('descarteExcesivo', () => {
  it('advierte solo por encima del 25 % de las filas', () => {
    expect(descarteExcesivo(75, 25)).toBe(false);
    expect(descarteExcesivo(74, 26)).toBe(true);
    expect(descarteExcesivo(0, 0)).toBe(false);
  });
});
