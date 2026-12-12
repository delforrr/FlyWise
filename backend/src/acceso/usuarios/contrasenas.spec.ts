import * as bcrypt from 'bcrypt';
import {
  COSTO_HASH,
  compararSinCuenta,
  hashearContrasena,
  requiereRehash,
} from './contrasenas.js';

describe('contraseñas', () => {
  it('hashea con el costo vigente y detecta hashes más débiles', async () => {
    const hash = await hashearContrasena('secreta');
    expect(bcrypt.getRounds(hash)).toBe(COSTO_HASH);
    expect(requiereRehash(hash)).toBe(false);
    expect(requiereRehash(await bcrypt.hash('secreta', 4))).toBe(true);
  });

  it('sin cuenta nunca acepta, ni siquiera la contraseña del hash descartable', async () => {
    await expect(compararSinCuenta('cualquiera')).resolves.toBe(false);
    await expect(compararSinCuenta('cuenta-inexistente')).resolves.toBe(false);
  });
});
