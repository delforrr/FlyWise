import { expect, it } from 'vitest';
import { resumenFilas } from '~/features/etl/utils/resumenFilas';

it('separa las excluidas de las que tienen errores', () => {
  expect(resumenFilas(48085, 38407, 38407)).toBe('48.085 cargadas · 38.407 excluidas · 0 con errores');
  expect(resumenFilas(5, 2)).toBe('5 cargadas · 2 con errores');
});
