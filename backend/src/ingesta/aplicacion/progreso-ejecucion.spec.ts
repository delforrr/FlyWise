import { progresoEjecucion } from './progreso-ejecucion.js';

describe('progresoEjecucion', () => {
  it('es indeterminado (null) mientras el total no se conoce', () => {
    expect(
      progresoEjecucion({ filasProcesadas: 500, filasTotales: 0 }),
    ).toBeNull();
  });

  it('calcula el porcentaje real con un decimal', () => {
    expect(progresoEjecucion({ filasProcesadas: 1, filasTotales: 3 })).toBe(
      33.3,
    );
  });

  it('cuenta las filas descartadas como avance', () => {
    expect(
      progresoEjecucion({
        filasProcesadas: 40,
        filasDescartadas: 10,
        filasTotales: 100,
      }),
    ).toBe(50);
  });

  it('nunca pasa de 100', () => {
    expect(progresoEjecucion({ filasProcesadas: 120, filasTotales: 100 })).toBe(
      100,
    );
  });
});
