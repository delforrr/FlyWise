import { slugDeNombre, slugLibre } from './slug-servicio.js';

describe('slugDeNombre', () => {
  it('quita tildes, signos y espacios', () => {
    expect(slugDeNombre('OurAirports: Aeropuertos de España')).toBe(
      'ourairports-aeropuertos-de-espana',
    );
  });

  it('usa un slug por defecto si el nombre no tiene letras ni números', () => {
    expect(slugDeNombre('¿?')).toBe('fuente');
  });

  it('no termina en guion al recortar un nombre largo', () => {
    const slug = slugDeNombre(`${'a'.repeat(59)} b`);
    expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });
});

describe('slugLibre', () => {
  it('devuelve la base si está libre', () => {
    expect(slugLibre('aeropuertos', new Set())).toBe('aeropuertos');
  });

  it('numera a partir de 2 cuando la base está ocupada', () => {
    expect(
      slugLibre('aeropuertos', new Set(['aeropuertos', 'aeropuertos-2'])),
    ).toBe('aeropuertos-3');
  });

  it('no toma el slug de una página de proveedor', () => {
    expect(slugLibre('oag', new Set())).toBe('oag-2');
  });
});
