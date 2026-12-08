import { progresoEjecucion } from './progreso-ejecucion.js';

describe('progresoEjecucion', () => {
  it('es indeterminado (null) mientras el total no se conoce', () => {
    expect(
      progresoEjecucion({
        estado: 'running',
        filasProcesadas: 500,
        filasTotales: 0,
      }),
    ).toBeNull();
  });

  it('calcula el porcentaje real con un decimal', () => {
    expect(
      progresoEjecucion({
        estado: 'running',
        filasProcesadas: 1,
        filasTotales: 3,
      }),
    ).toBe(33.3);
  });

  it('cuenta las filas descartadas como avance', () => {
    expect(
      progresoEjecucion({
        estado: 'running',
        filasProcesadas: 40,
        filasDescartadas: 10,
        filasTotales: 100,
      }),
    ).toBe(50);
  });

  it('leídas igual a total no es 100 % hasta completar', () => {
    const filas = { filasProcesadas: 120, filasTotales: 100 };
    expect(progresoEjecucion({ estado: 'running', ...filas })).toBeNull();
    expect(progresoEjecucion({ estado: 'completed', ...filas })).toBe(100);
  });
});
