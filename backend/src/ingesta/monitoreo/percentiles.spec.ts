import { percentil, resumirLatencias } from './percentiles.js';

describe('percentiles de latencia', () => {
  it('calcula p50 y p95 por rango más cercano', () => {
    const muestras = Array.from({ length: 100 }, (_, i) => i + 1);
    expect(resumirLatencias(muestras)).toEqual({
      muestras: 100,
      p50: 50,
      p95: 95,
      max: 100,
    });
  });

  it('ordena las muestras sin importar el orden de llegada', () => {
    expect(resumirLatencias([30, 10, 20]).p50).toBe(20);
  });

  it('con una sola muestra todos los percentiles la devuelven', () => {
    expect(resumirLatencias([42])).toEqual({
      muestras: 1,
      p50: 42,
      p95: 42,
      max: 42,
    });
  });

  it('sin muestras devuelve ceros y descarta valores no numéricos', () => {
    expect(resumirLatencias([])).toEqual({
      muestras: 0,
      p50: 0,
      p95: 0,
      max: 0,
    });
    expect(resumirLatencias([Number.NaN, 5]).muestras).toBe(1);
    expect(percentil([], 95)).toBe(0);
  });
});
