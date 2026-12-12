import { describe, expect, it } from 'vitest';
import { icons } from '@iconify-json/flagpack/icons.json';
import { iconoBandera, nombrePais, SIN_BANDERA } from '../../app/features/turismo/utils/paises';

const nombresIntl = new Intl.DisplayNames(['es'], { type: 'region' });
const LETRAS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** Todos los códigos alfa-2 que Intl reconoce como región. */
const regiones = [...LETRAS].flatMap(a => [...LETRAS].map(b => a + b)).filter((codigo) => {
  try {
    const nombre = nombresIntl.of(codigo);
    return Boolean(nombre) && nombre !== codigo;
  } catch {
    return false;
  }
});

describe('países', () => {
  it('nombra el país en español y cae al nombre del catálogo si el código no sirve', () => {
    expect(nombrePais('ru', 'Russia')).toBe('Rusia');
    expect(nombrePais('GB', 'United Kingdom')).toBe('Reino Unido');
    expect(nombrePais(null, 'Russia')).toBe('Russia');
    expect(nombrePais('R1', 'Russia')).toBe('Russia');
  });

  it('cada región reconocida tiene su bandera en flagpack, salvo las listadas sin bandera', () => {
    const faltantes = regiones
      .map(codigo => [codigo, iconoBandera(codigo)] as const)
      .filter(([codigo, icono]) => icono ? !(icono.replace('i-flagpack-', '') in icons) : !SIN_BANDERA.has(codigo));
    expect(faltantes).toEqual([]);
  });

  it('sin código válido o sin bandera no hay ícono', () => {
    expect(iconoBandera('fr')).toBe('i-flagpack-fr');
    expect(iconoBandera('BQ')).toBe('i-flagpack-bq-bo');
    expect(iconoBandera('GB')).toBe('i-flagpack-gb-ukm');
    expect(iconoBandera('XK')).toBeNull();
    expect(iconoBandera('')).toBeNull();
    expect(iconoBandera(null)).toBeNull();
  });
});
