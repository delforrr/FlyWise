import { validarProgramacion } from './programacion-servicio.js';
import { mesCalendarioAnterior } from '../../operaciones/dominio/periodos.js';

describe('programación por zona horaria', () => {
  it.each([
    ['2026-01-01T02:59:59Z', 'America/Argentina/Buenos_Aires', '2025-11'],
    ['2026-01-01T03:00:00Z', 'America/Argentina/Buenos_Aires', '2025-12'],
    ['2026-03-31T14:59:59Z', 'Asia/Tokyo', '2026-02'],
    ['2026-03-31T15:00:00Z', 'Asia/Tokyo', '2026-03'],
  ])('resuelve %s en %s como %s', (instante, zona, esperado) => {
    expect(mesCalendarioAnterior(zona, new Date(instante))).toBe(esperado);
  });

  it('rechaza horarios y zonas que BullMQ no puede programar', () => {
    expect(() =>
      validarProgramacion({ expresionCron: '0 27 * * *' }),
    ).toThrow();
    expect(() =>
      validarProgramacion({ zonaHoraria: 'Zona/Inexistente' }),
    ).toThrow();
  });
});
