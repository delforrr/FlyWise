import { fixtureTurismo } from '../../../test/helpers/fixtures-turismo.js';
import {
  encabezadosTravelpayouts,
  interpretarPreciosMensuales,
  urlPreciosMensuales,
} from './travelpayouts.js';

describe('Travelpayouts', () => {
  it('pide los precios mensuales en USD y solo interpola códigos IATA', () => {
    const url = new URL(urlPreciosMensuales('EZE', 'MAD'));
    expect(url.origin + url.pathname).toBe(
      'https://api.travelpayouts.com/v1/prices/monthly',
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      origin: 'EZE',
      destination: 'MAD',
      currency: 'USD',
    });
    expect(() => urlPreciosMensuales('EZE&x=1', 'MAD')).toThrow();
    expect(encabezadosTravelpayouts('t')).toEqual({ 'x-access-token': 't' });
  });

  it('ordena los meses del más barato al más caro', () => {
    const precios = interpretarPreciosMensuales(
      fixtureTurismo('travelpayouts-mensual'),
    );
    expect(precios.length).toBeGreaterThan(1);
    expect(precios.map((p) => p.precio)).toEqual(
      [...precios.map((p) => p.precio)].sort((a, b) => a - b),
    );
    expect(precios.find((p) => p.mes === '2026-12')).toEqual({
      mes: '2026-12',
      precio: 1017,
      aerolinea: 'KL',
      numeroVuelo: '702',
      escalas: 1,
      salida: '2026-12-23T17:00:00-03:00',
      regreso: '2027-01-01T06:00:00+01:00',
    });
  });

  it('descarta meses inválidos y falla si la respuesta no es un éxito', () => {
    expect(
      interpretarPreciosMensuales({
        success: true,
        data: { '2027-01': { price: 0 }, otro: { price: 10 } },
      }),
    ).toEqual([]);
    expect(interpretarPreciosMensuales({ success: true, data: {} })).toEqual(
      [],
    );
    expect(() => interpretarPreciosMensuales({ success: false })).toThrow();
    expect(() => interpretarPreciosMensuales(null)).toThrow();
  });
});
