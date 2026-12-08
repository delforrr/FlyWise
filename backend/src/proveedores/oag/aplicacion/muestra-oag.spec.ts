import { fechasDeMuestra } from './muestra-oag.js';

describe('fechasDeMuestra', () => {
  it('toma tres fechas separadas que caen en días de semana distintos', () => {
    const fechas = fechasDeMuestra('2026-02', 6);
    expect(fechas).toEqual(['2026-02-07', '2026-02-17', '2026-02-27']);
    const dias = fechas.map((fecha) => new Date(fecha).getUTCDay());
    expect(new Set(dias).size).toBe(3);
  });

  it('entre siete rutas cubre todos los días de la semana', () => {
    const dias = Array.from({ length: 7 }, (_, indice) =>
      fechasDeMuestra('2026-12', indice),
    )
      .flat()
      .map((fecha) => new Date(fecha).getUTCDay());
    expect(new Set(dias).size).toBe(7);
  });
});
