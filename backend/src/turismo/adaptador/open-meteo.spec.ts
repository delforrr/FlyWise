import { fixtureTurismo } from '../../../test/helpers/fixtures-turismo.js';
import {
  interpretarHistorico,
  interpretarPronostico,
  urlHistorico,
  urlPronostico,
} from './open-meteo.js';

const madrid = { lat: 40.41678, lon: -3.70379 };

describe('urlPronostico y urlHistorico', () => {
  it('piden la coordenada redondeada, cinco días y la zona horaria de la ciudad', () => {
    const url = new URL(urlPronostico(madrid));
    expect(url.searchParams.get('latitude')).toBe('40.42');
    expect(url.searchParams.get('longitude')).toBe('-3.7');
    expect(url.searchParams.get('forecast_days')).toBe('5');
    expect(url.searchParams.get('timezone')).toBe('auto');
  });

  it('el histórico abarca los cinco años completos anteriores', () => {
    const url = new URL(urlHistorico(madrid, new Date('2026-12-09T12:00:00Z')));
    expect(url.searchParams.get('start_date')).toBe('2021-01-01');
    expect(url.searchParams.get('end_date')).toBe('2025-12-31');
  });
});

describe('interpretarPronostico', () => {
  it('interpreta la respuesta real', () => {
    const pronostico = interpretarPronostico(
      fixtureTurismo('open-meteo-pronostico'),
    );
    expect(pronostico.zonaHoraria).toBe('Europe/Madrid');
    expect(pronostico.actual).toEqual({
      hora: '2026-12-10T00:30',
      temperatura: 0.9,
      sensacion: -1.5,
      codigo: 45,
      esDeDia: false,
    });
    expect(pronostico.dias).toHaveLength(5);
    expect(pronostico.dias[0]).toEqual({
      fecha: '2026-12-10',
      codigo: 45,
      maxima: 11.5,
      minima: -1.5,
      probabilidadLluvia: 0,
    });
  });

  it('descarta los días incompletos y tolera una respuesta sin «current»', () => {
    const pronostico = interpretarPronostico({
      daily: {
        time: ['2026-12-10', '2026-12-11'],
        weather_code: [1, null],
        temperature_2m_max: [20, 21],
        temperature_2m_min: [10, 11],
      },
    });
    expect(pronostico.actual).toBeNull();
    expect(pronostico.dias).toEqual([
      {
        fecha: '2026-12-10',
        codigo: 1,
        maxima: 20,
        minima: 10,
        probabilidadLluvia: null,
      },
    ]);
  });
});

describe('interpretarHistorico', () => {
  it('interpreta un año real día por día', () => {
    const dias = interpretarHistorico(fixtureTurismo('open-meteo-historico'));
    expect(dias).toHaveLength(365);
    expect(dias[0].fecha).toBe('2025-01-01');
    expect(typeof dias[0].maxima).toBe('number');
  });
});
