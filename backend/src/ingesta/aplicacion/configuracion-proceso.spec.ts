import { alcanceOperaciones } from './configuracion-proceso.js';

describe('alcanceOperaciones', () => {
  it('lee el mes y los tramos de una conexión válida', () => {
    expect(
      alcanceOperaciones({
        periodo: '2026-03',
        origenId: 'a',
        destinoId: 'b',
        tramos: [{ origenId: 'a', destinoId: 'b' }],
      }),
    ).toEqual({
      periodo: '2026-03',
      origenId: 'a',
      destinoId: 'b',
      tramos: [{ origenId: 'a', destinoId: 'b' }],
    });
  });

  it('devuelve período vacío y sin tramos si la columna no trae esos campos', () => {
    expect(alcanceOperaciones({})).toEqual({
      periodo: '',
      origenId: undefined,
      destinoId: undefined,
      tramos: undefined,
    });
  });

  it('descarta valores que no son texto y tramos incompletos', () => {
    const alcance = alcanceOperaciones({
      periodo: 202603,
      origenId: null,
      tramos: [{ origenId: 'a', destinoId: 'b' }, { origenId: 'c' }, null, 'x'],
    });
    expect(alcance.periodo).toBe('');
    expect(alcance.origenId).toBeUndefined();
    expect(alcance.tramos).toEqual([{ origenId: 'a', destinoId: 'b' }]);
  });

  it('ignora tramos que no son una lista', () => {
    expect(alcanceOperaciones({ tramos: 'a-b' }).tramos).toBeUndefined();
  });
});
