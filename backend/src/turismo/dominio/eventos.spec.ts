import {
  eventosCercanos,
  radioKm,
  unirEventos,
  type EventoGdacs,
} from './eventos.js';

const ahora = new Date('2026-12-06T12:00:00Z');
const evento = (id: string, extra: Partial<EventoGdacs> = {}): EventoGdacs => ({
  id,
  tipo: 'EQ',
  nivel: 'verde',
  nombre: id,
  lat: 0,
  lon: 0,
  desde: '2026-12-01T00:00:00.000Z',
  hasta: '2026-12-05T00:00:00.000Z',
  severidad: null,
  paisesAfectados: [],
  url: null,
  ...extra,
});

describe('radioKm', () => {
  it('crece con la severidad y es mayor para ciclones', () => {
    expect(radioKm({ tipo: 'EQ', nivel: 'verde' })).toBe(150);
    expect(radioKm({ tipo: 'EQ', nivel: 'naranja' })).toBe(300);
    expect(radioKm({ tipo: 'FL', nivel: 'rojo' })).toBe(1000);
    expect(radioKm({ tipo: 'TC', nivel: 'naranja' })).toBe(1000);
  });
});

describe('eventosCercanos', () => {
  it('filtra por radio según severidad y ordena por gravedad y fecha', () => {
    const eventos = [
      evento('sismo-cerca'),
      evento('sismo-lejos'),
      evento('ciclon', { tipo: 'TC', nivel: 'naranja' }),
      evento('rojo', { nivel: 'rojo', hasta: '2026-11-20T00:00:00.000Z' }),
    ];
    const distancias = new Map([
      ['sismo-cerca', 120.4],
      ['sismo-lejos', 151],
      ['ciclon', 900],
      ['rojo', 999],
    ]);
    expect(
      eventosCercanos(eventos, { distancias, paisIso2: 'AR', ahora }).map(
        (e) => [e.id, e.distanciaKm],
      ),
    ).toEqual([
      ['rojo', 999],
      ['ciclon', 900],
      ['sismo-cerca', 120],
    ]);
  });

  it('descarta lo terminado hace más de 30 días y lo que no tiene distancia', () => {
    const viejo = evento('viejo', { hasta: '2026-11-01T00:00:00.000Z' });
    const distancias = new Map([['viejo', 10]]);
    expect(
      eventosCercanos([viejo, evento('sin-distancia')], {
        distancias,
        paisIso2: null,
        ahora,
      }),
    ).toEqual([]);
  });

  it('las sequías cuentan por país afectado, no por distancia al centroide', () => {
    const sequia = evento('sequia', {
      tipo: 'DR',
      nivel: 'naranja',
      paisesAfectados: ['BR', 'CO'],
    });
    const distancias = new Map([['sequia', 4000]]);
    expect(
      eventosCercanos([sequia], { distancias, paisIso2: 'br', ahora }),
    ).toHaveLength(1);
    expect(
      eventosCercanos([sequia], { distancias, paisIso2: 'AR', ahora }),
    ).toHaveLength(0);
  });
});

describe('unirEventos', () => {
  it('no repite eventos que vienen en la consulta global y en la del país', () => {
    expect(
      unirEventos([evento('a'), evento('b')], [evento('b')]).map((e) => e.id),
    ).toEqual(['a', 'b']);
  });
});
