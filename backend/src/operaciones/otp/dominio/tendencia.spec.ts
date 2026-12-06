import { seriesTendencia, type MesPublicado } from './tendencia.js';

const mes = (
  periodo: string,
  aerolinea: string,
  datos: Partial<MesPublicado> = {},
): MesPublicado => ({
  periodo,
  aerolinea,
  vuelosTotales: 100,
  vuelosCancelados: 0,
  vuelosPuntuales: 80,
  vuelosSinEvidencia: 0,
  vuelosSinEstado: 0,
  vuelosDesviados: 0,
  demoraLlegadaTotalMinutos: 1000,
  ...datos,
});

describe('seriesTendencia', () => {
  it('ordena los meses y deja en null los que no tienen métrica', () => {
    const [par] = seriesTendencia(
      ['2026-03', '2026-01', '2026-02'],
      [mes('2026-01', 'AR'), mes('2026-03', 'AR')],
    );
    expect(par.puntos.map((p) => [p.periodo, p.otp15])).toEqual([
      ['2026-01', 80],
      ['2026-02', null],
      ['2026-03', 80],
    ]);
    expect(par.puntos[1]).toMatchObject({ vuelos: 0, tasaCancelacion: null });
  });

  it('la serie del par pondera por vuelos en lugar de promediar porcentajes', () => {
    const [par, aa, ar] = seriesTendencia(
      ['2026-01'],
      [
        mes('2026-01', 'AR', { vuelosTotales: 300, vuelosPuntuales: 270 }),
        mes('2026-01', 'AA', { vuelosTotales: 100, vuelosPuntuales: 50 }),
      ],
    );
    expect(par.aerolinea).toBeNull();
    // (270 + 50) / 400 = 80 %, no el promedio simple de 90 % y 50 %.
    expect(par.puntos[0]).toMatchObject({ vuelos: 400, otp15: 80 });
    expect([aa.aerolinea, ar.aerolinea]).toEqual(['AA', 'AR']);
    expect(ar.puntos[0].otp15).toBe(90);
  });

  it('calcula cancelación y demora promedio con las reglas del dominio', () => {
    const [, ar] = seriesTendencia(
      ['2026-01'],
      [
        mes('2026-01', 'AR', {
          vuelosCancelados: 10,
          vuelosPuntuales: 72,
          demoraLlegadaTotalMinutos: 900,
        }),
      ],
    );
    expect(ar.puntos[0].tasaCancelacion).toBe(10);
    expect(ar.puntos[0].demoraPromedioMin).toBe(10);
    expect(ar.puntos[0].otp15).toBe(80);
  });

  it('sin meses publicados devuelve solo la serie del par, vacía', () => {
    const series = seriesTendencia(['2026-01'], []);
    expect(series).toHaveLength(1);
    expect(series[0].puntos[0].otp15).toBeNull();
  });
});
