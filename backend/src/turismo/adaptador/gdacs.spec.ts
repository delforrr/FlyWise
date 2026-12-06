import { fixtureTurismo } from '../../../test/helpers/fixtures-turismo.js';
import { interpretarEventos, urlEventos } from './gdacs.js';

const desde = new Date('2026-11-06T12:00:00Z');
const hasta = new Date('2026-12-06T12:00:00Z');

describe('urlEventos', () => {
  it('sin país pide solo naranjas y rojos de todo el mundo', () => {
    const url = new URL(urlEventos(desde, hasta));
    expect(Object.fromEntries(url.searchParams)).toEqual({
      fromdate: '2026-11-06',
      todate: '2026-12-06',
      alertlevel: 'orange;red',
    });
  });

  it('con ISO alfa-3 pide todos los niveles del país; un alfa-2 se ignora', () => {
    expect(
      new URL(urlEventos(desde, hasta, 'ARG')).searchParams.get('country'),
    ).toBe('ARG');
    const alfa2 = new URL(urlEventos(desde, hasta, 'AR')).searchParams;
    expect(alfa2.get('country')).toBeNull();
    expect(alfa2.get('alertlevel')).toBe('orange;red');
  });
});

describe('interpretarEventos', () => {
  it('interpreta la respuesta real y no repite un evento', () => {
    const eventos = interpretarEventos(fixtureTurismo('gdacs-eventos'));
    expect(eventos).toHaveLength(8);
    expect(eventos.find((e) => e.id === 'DR-1023877')).toMatchObject({
      tipo: 'DR',
      nivel: 'naranja',
      paisesAfectados: expect.arrayContaining(['BR', 'CO']),
    });
    expect(eventos[0]).toEqual({
      id: 'EQ-1581365',
      tipo: 'EQ',
      nivel: 'verde',
      nombre: 'Earthquake in Russia',
      lat: 52.2657,
      lon: 158.6338,
      desde: '2026-12-06T19:50:08.000Z',
      hasta: '2026-12-06T19:50:08.000Z',
      severidad: 'Magnitude 4.8M, Depth:75.898km',
      paisesAfectados: ['RU'],
      url: 'https://www.gdacs.org/report.aspx?eventid=1581365&episodeid=1751108&eventtype=EQ',
    });
  });

  it('se queda con el episodio más reciente de cada evento', () => {
    const feature = (episodeid: number, alertlevel: string) => ({
      geometry: { type: 'Point', coordinates: [10, 20] },
      properties: {
        eventtype: 'TC',
        eventid: 7,
        episodeid,
        alertlevel,
        fromdate: '2026-12-01T00:00:00',
      },
    });
    const [evento] = interpretarEventos({
      features: [feature(2, 'Orange'), feature(1, 'Green')],
    });
    expect(evento.nivel).toBe('naranja');
  });

  it('descarta eventos incompletos y tolera cuerpos vacíos', () => {
    expect(interpretarEventos(null)).toEqual([]);
    expect(
      interpretarEventos({
        features: [
          { properties: { eventtype: 'EQ', eventid: 1, alertlevel: 'Green' } },
          {
            geometry: { coordinates: [0, 0] },
            properties: {
              eventtype: 'EQ',
              eventid: 2,
              alertlevel: 'Purple',
              fromdate: '2026-12-01',
            },
          },
        ],
      }),
    ).toEqual([]);
  });
});
