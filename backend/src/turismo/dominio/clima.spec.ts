import {
  type DiaHistorico,
  type MesClima,
  mesesAgradables,
  promediosMensuales,
} from './clima.js';

const dia = (
  fecha: string,
  maxima: number | null,
  minima: number | null,
  lluvia: number | null,
): DiaHistorico => ({ fecha, maxima, minima, lluvia });

describe('promediosMensuales', () => {
  it('promedia temperaturas por día y la lluvia total del mes entre años', () => {
    const meses = promediosMensuales([
      dia('2024-01-01', 30, 20, 10),
      dia('2024-01-02', 32, 22, 5),
      dia('2025-01-01', 28, null, 1),
      dia('2025-02-01', null, null, null),
    ]);
    // Enero: 2024 llovió 15 mm y 2025 1 mm → 8 mm; febrero no tiene datos.
    expect(meses).toEqual([{ mes: 1, maxima: 30, minima: 21, lluvia: 8 }]);
  });
});

const mes = (n: number, maxima: number, lluvia: number): MesClima => ({
  mes: n,
  maxima,
  minima: maxima - 10,
  lluvia,
});

describe('mesesAgradables', () => {
  it('elige los meses templados que no son lluviosos', () => {
    const meses = [
      mes(1, 8, 40),
      mes(4, 20, 60),
      mes(5, 24, 140),
      mes(7, 33, 10),
      mes(10, 22, 70),
    ];
    // Mediana 60 → lluvioso es más de 90 mm: mayo queda afuera; julio es seco pero caluroso.
    expect(mesesAgradables(meses)).toEqual({
      meses: [4, 10],
      criterio: 'rango',
    });
  });

  it('en un clima seco unos pocos milímetros no descartan el invierno templado', () => {
    // Dubái: llueve casi solo en invierno, y poco.
    const dubai = [
      mes(1, 24, 12),
      mes(2, 26, 20),
      mes(5, 38, 0),
      mes(7, 41, 0),
      mes(12, 26, 8),
    ];
    expect(mesesAgradables(dubai).meses).toEqual([1, 2, 12]);
  });

  it('si ninguno cumple recomienda los tres no lluviosos más cercanos al rango', () => {
    const desierto = [
      mes(1, 29.5, 5),
      mes(2, 30, 5),
      mes(3, 34, 5),
      mes(6, 41, 0),
      mes(7, 42, 0),
      mes(12, 29, 10),
    ];
    expect(mesesAgradables(desierto)).toEqual({
      meses: [1, 2, 12],
      criterio: 'mas-templados',
    });
  });

  it('sin datos no recomienda nada', () => {
    expect(mesesAgradables([])).toEqual({ meses: [], criterio: 'rango' });
  });
});
