import { expect, it } from 'vitest';
import { tieneProblema } from '../../app/features/etl/utils/estadoEtl';

it('una sola definición de problema: error o advertencias, no descartes de una carga publicada', () => {
  expect(tieneProblema({ estado: 'error' })).toBe(true);
  expect(tieneProblema({ estado: 'advertencia' })).toBe(true);
  expect(tieneProblema({ estado: 'success' })).toBe(false);
  expect(tieneProblema({ estado: 'running' })).toBe(false);
});
