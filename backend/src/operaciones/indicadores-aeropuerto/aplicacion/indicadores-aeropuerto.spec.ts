import {
  resumirPuntualidad,
  type MedicionPuntualidad,
} from './indicadores-aeropuerto.js';

const semana = (
  hasta: string,
  llegada: number,
  vigente = false,
): MedicionPuntualidad => ({
  granularidad: 'WK',
  desde: hasta,
  hasta,
  llegada,
  vigente,
});

describe('Puntualidad de un aeropuerto', () => {
  it('arma la tendencia sin repetir fechas y gana la vigente', () => {
    const resumen = resumirPuntualidad([
      semana('2026-11-14', 0.9, true),
      semana('2026-11-07', 0.7),
      semana('2026-11-14', 0.5),
    ]);
    expect(resumen).toMatchObject({ semanal: 90, acumuladoAnual: null });
    expect(resumen?.tendencia).toEqual([
      { hasta: '2026-11-07', valor: 70 },
      { hasta: '2026-11-14', valor: 90 },
    ]);
  });

  it('con una sola fecha no hay tendencia', () => {
    expect(
      resumirPuntualidad([semana('2026-11-14', 0.8, true)])?.tendencia,
    ).toEqual([]);
  });

  it('sin medición vigente no informa puntualidad', () => {
    expect(resumirPuntualidad([semana('2026-11-14', 0.8)])).toBeNull();
  });
});
