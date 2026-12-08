import { instantaneasADepurar } from './retencion.js';

describe('Retención de instantáneas EUROCONTROL', () => {
  const ids = Array.from({ length: 15 }, (_, i) => `i${i}`);

  it('conserva las 12 más recientes', () => {
    expect(instantaneasADepurar(ids, 'i0')).toEqual(['i12', 'i13', 'i14']);
    expect(instantaneasADepurar(ids.slice(0, 12), 'i0')).toEqual([]);
  });

  it('nunca depura la vigente', () => {
    expect(instantaneasADepurar(ids, 'i13')).toEqual(['i12', 'i14']);
  });
});
