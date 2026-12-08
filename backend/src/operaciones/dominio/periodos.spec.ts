import {
  diasDelMes,
  esPeriodo,
  mesesCerrados,
  periodoParaFecha,
  periodosHaciaAtras,
} from './periodos.js';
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
  it('enumera períodos hacia atrás cruzando el año', () => {
    expect(periodosHaciaAtras('2026-02', 3)).toEqual([
      '2026-02',
      '2026-01',
      '2025-12',
    ]);
  });
  it('rechaza fechas inexistentes', () => {
    expect(esFechaIso('2026-02-29')).toBe(false);
    expect(esFechaIso('2024-02-29')).toBe(true);
  });
});

describe('periodoParaFecha', () => {
  const disponibles = ['2025-03', '2026-03', '2026-02', '2025-12'];

  it('lleva una fecha futura al mismo mes del año más reciente con datos', () => {
    expect(periodoParaFecha('2027-03-15', disponibles)).toBe('2026-03');
    expect(periodoParaFecha('2030-12-31', disponibles)).toBe('2025-12');
  });

  it('no depende del orden de los períodos disponibles', () => {
    expect(periodoParaFecha('2026-03-01', [...disponibles].reverse())).toBe(
      '2026-03',
    );
  });

  it('devuelve null si ese mes no tiene datos publicados', () => {
    expect(periodoParaFecha('2026-07-04', disponibles)).toBeNull();
    expect(periodoParaFecha('2026-07-04', [])).toBeNull();
  });
});
