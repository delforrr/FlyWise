import { descarteExcesivo, tasaExito } from './descartes.js';

describe('descarteExcesivo', () => {
  it('advierte solo por encima del 25 % de las filas', () => {
    expect(descarteExcesivo(75, 25)).toBe(false);
    expect(descarteExcesivo(74, 26)).toBe(true);
    expect(descarteExcesivo(0, 0)).toBe(false);
  });
});

describe('tasaExito', () => {
  it('es el porcentaje de filas cargadas sobre las analizadas, con un decimal', () => {
    expect(tasaExito(75, 25)).toBe(75);
    expect(tasaExito(2, 1)).toBe(66.7);
    expect(tasaExito(10, -3)).toBe(100);
  });

  it('es null cuando la carga no analizó filas', () => {
    expect(tasaExito(0, 0)).toBeNull();
  });
});
