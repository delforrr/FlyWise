import { causaDe } from '../../../ingesta/aplicacion/causa-fallo.js';
import { exigirCsvPublicable } from './csv-publicable.js';

const causa = (
  lectura: { encabezadosValidos?: boolean; diasObservados?: number },
  conteo: { processed?: number; discarded?: number } = {},
) => {
  try {
    exigirCsvPublicable(
      { encabezadosValidos: true, diasObservados: 30, ...lectura },
      { processed: 10, discarded: 0, ...conteo },
      '2026-11',
    );
    return null;
  } catch (error) {
    return causaDe(error);
  }
};

describe('exigirCsvPublicable', () => {
  it('acepta un mes completo', () => expect(causa({})).toBeNull());
  it.each([
    ['sin filas', {}, { processed: 0 }, 'NO_PUBLICADO'],
    ['mes incompleto', { diasObservados: 12 }, {}, 'NO_PUBLICADO'],
    ['con descartes', {}, { discarded: 1 }, 'DESCARTES'],
    ['cabecera', { encabezadosValidos: false }, {}, 'FORMATO_INVALIDO'],
  ])('%s', (_nombre, lectura, conteo, esperada) => {
    expect(causa(lectura, conteo)).toBe(esperada);
  });
});
