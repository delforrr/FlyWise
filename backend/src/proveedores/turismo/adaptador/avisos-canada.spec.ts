import { indexarAvisos } from './avisos-canada.js';

describe('indexarAvisos', () => {
  it('indexa por ISO y traduce el nivel oficial', () => {
    const indice = indexarAvisos({
      data: {
        AR: {
          'country-iso': 'AR',
          'country-eng': 'Argentina',
          'advisory-state': 0,
          'has-regional-advisory': 1,
          'date-published': { asp: '2026-11-30T13:32:44-05:00' },
          eng: { 'url-slug': 'argentina' },
        },
        AF: {
          'country-iso': 'AF',
          'country-eng': 'Afghanistan',
          'advisory-state': 3,
          eng: { 'url-slug': 'afghanistan' },
        },
      },
    });
    expect(indice.get('AR')).toEqual({
      paisEn: 'Argentina',
      aviso: {
        fuente: 'Gobierno de Canadá',
        nivel: 0,
        resumen: 'Tomar precauciones normales',
        avisosRegionales: true,
        publicado: '2026-11-30T13:32:44-05:00',
        url: 'https://travel.gc.ca/destinations/argentina',
      },
    });
    expect(indice.get('AF')?.aviso).toMatchObject({
      nivel: 3,
      resumen: 'Evitar todo viaje',
      publicado: null,
    });
  });

  it('descarta entradas sin nivel válido o sin página, y tolera respuestas vacías', () => {
    const indice = indexarAvisos({
      data: {
        XX: {
          'country-iso': 'XX',
          'advisory-state': 7,
          eng: { 'url-slug': 'x' },
        },
        YY: { 'country-iso': 'YY', 'advisory-state': 1 },
      },
    });
    expect(indice.size).toBe(0);
    expect(indexarAvisos(null).size).toBe(0);
  });
});
