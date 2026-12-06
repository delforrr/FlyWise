import { normalizeCatalogRow, catalogValue } from './catalogo.js';

describe('OpenFlights catalog validation', () => {
  it('keeps inactive aerolineas and unknown activity', () => {
    expect(
      normalizeCatalogRow('aerolineas', {
        idOpenflights: '2',
        nombre: 'Historical',
        activa: 'n',
      }),
    ).toMatchObject({ activa: false });
    expect(
      normalizeCatalogRow('aerolineas', {
        idOpenflights: '3',
        nombre: 'Unknown estado',
        activa: '\\N',
      }),
    ).toMatchObject({ activa: null });
  });
  it('keeps entities when optional codes are malformed', () => {
    expect(
      normalizeCatalogRow('aerolineas', {
        idOpenflights: '1',
        nombre: 'Aerolinea',
        iata: 'N/A',
        icao: '-',
      }),
    ).toMatchObject({ iata: null, icao: null });
  });
  it('preserves meaningful text and rejects sentinel identities', () => {
    expect(catalogValue('-')).toBe('-');
    expect(catalogValue(' \\N ')).toBeNull();
    expect(() =>
      normalizeCatalogRow('aerolineas', {
        idOpenflights: '-1',
        nombre: 'Unknown',
      }),
    ).toThrow(/marcador/);
  });
  it('retains escalas and codigoCompartido, rejects fractional escalas', () => {
    expect(
      normalizeCatalogRow('rutas', {
        codigoOrigen: 'AAA',
        codigoDestino: 'BBB',
        escalas: '1',
        codigoCompartido: 'Y',
      }),
    ).toMatchObject({ escalas: 1, codigoCompartido: true });
    expect(() => normalizeCatalogRow('rutas', { escalas: '1.5' })).toThrow(
      /escalas/,
    );
    expect(() =>
      normalizeCatalogRow('rutas', { escalas: '2147483648' }),
    ).toThrow(/escalas/);
  });
});
