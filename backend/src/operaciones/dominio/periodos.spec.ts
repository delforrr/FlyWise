import { diasDelMes, esPeriodo, mesesCerrados } from './periodos.js';
import { esFechaIso } from './fechas.js';

describe('Periodos y fechas', () => {
  it.each(['0000-01', '2026-13', '2026-1', '2026-01-01', ''])(
    'rechaza el periodo %p',
    (texto) => expect(esPeriodo(texto)).toBe(false),
  );
  it('cuenta los días del mes, incluido el bisiesto', () => {
    expect(diasDelMes('2024-02')).toBe(29);
    expect(diasDelMes('2026-02')).toBe(28);
    expect(diasDelMes('2026-12')).toBe(31);
  });
  it('cierra los meses según la zona horaria', () => {
    const instante = new Date('2026-03-01T01:00:00Z');
    expect(mesesCerrados('UTC', 2, instante)).toEqual(['2026-02', '2026-01']);
    expect(
      mesesCerrados('America/Argentina/Buenos_Aires', 1, instante),
    ).toEqual(['2026-01']);
  });
  it('rechaza fechas inexistentes', () => {
    expect(esFechaIso('2026-02-29')).toBe(false);
    expect(esFechaIso('2024-02-29')).toBe(true);
  });
});
