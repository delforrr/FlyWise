import { jest } from '@jest/globals';
import { completarConPlazo } from './resumen-ciudades.js';

describe('completarConPlazo', () => {
  afterEach(() => jest.useRealTimers());

  it('conserva el orden y nunca corre más consultas que el límite', async () => {
    let enCurso = 0;
    let maximo = 0;
    const resultado = await completarConPlazo([1, 2, 3, 4, 5], {
      limite: 2,
      plazoMs: 1000,
      porDefecto: 0,
      completar: async (n) => {
        maximo = Math.max(maximo, ++enCurso);
        await new Promise((r) => setTimeout(r, 5 - n));
        enCurso--;
        return n * 10;
      },
    });
    expect(resultado).toEqual([10, 20, 30, 40, 50]);
    expect(maximo).toBe(2);
  });

  it('lo que falla sale con el valor por defecto', async () => {
    const resultado = await completarConPlazo(['a', 'b'], {
      limite: 2,
      plazoMs: 1000,
      porDefecto: null,
      completar: (x) =>
        x === 'a' ? Promise.reject(new Error('caída')) : Promise.resolve(x),
    });
    expect(resultado).toEqual([null, 'b']);
  });

  it('al vencer el plazo responde con lo que llegó y lo demás sigue en segundo plano', async () => {
    jest.useFakeTimers();
    let liberar: () => void = () => undefined;
    const lenta = new Promise<string>((r) => {
      liberar = () => r('tarde');
    });
    const terminadas: string[] = [];
    const respuesta = completarConPlazo(['rapida', 'lenta'], {
      limite: 2,
      plazoMs: 100,
      porDefecto: 'sin dato',
      completar: async (x) => {
        const valor = x === 'lenta' ? await lenta : x;
        terminadas.push(valor);
        return valor;
      },
    });
    await jest.advanceTimersByTimeAsync(100);
    expect(await respuesta).toEqual(['rapida', 'sin dato']);
    liberar();
    await jest.advanceTimersByTimeAsync(0);
    expect(terminadas).toEqual(['rapida', 'tarde']);
  });
});
