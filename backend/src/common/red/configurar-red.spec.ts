import { getDefaultAutoSelectFamilyAttemptTimeout } from 'node:net';
import { expect, it } from '@jest/globals';
import { configurarRed } from './configurar-red.js';

it('da a cada dirección margen suficiente para conectar', () => {
  configurarRed();
  expect(getDefaultAutoSelectFamilyAttemptTimeout()).toBe(2000);
});
