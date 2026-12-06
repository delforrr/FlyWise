import { jest } from '@jest/globals';
import {
  RegistroCalentadores,
  type LecturaCalentable,
} from './calentamiento-cache.js';
import { OrquestadorCalentamiento } from './orquestador-calentamiento.js';

const lectura = (
  nombre: string,
  calentar: LecturaCalentable['calentar'],
): LecturaCalentable => ({ nombre, calentar });

describe('OrquestadorCalentamiento', () => {
  let registro: RegistroCalentadores;
  let orquestador: OrquestadorCalentamiento;

  beforeEach(() => {
    registro = new RegistroCalentadores();
    orquestador = new OrquestadorCalentamiento(registro);
    jest.spyOn(orquestador['logger'], 'log').mockImplementation(() => {});
    jest.spyOn(orquestador['logger'], 'warn').mockImplementation(() => {});
  });

  it('calienta todas las lecturas registradas y resume claves y filas', async () => {
    registro.registrar(
      lectura('a', () => Promise.resolve({ filas: 10 })),
      lectura('b', () => Promise.resolve({ filas: 5 })),
    );
    const resumen = await orquestador.calentar();
    expect(resumen).toMatchObject({
      lecturas: 2,
      claves: 2,
      filas: 15,
      errores: 0,
    });
    expect(resumen.duracionMs).toBeGreaterThanOrEqual(0);
  });

  it('sin lecturas registradas no hace nada', async () => {
    expect(await orquestador.calentar()).toMatchObject({
      lecturas: 0,
      claves: 0,
    });
  });

  it('una lectura que falla no impide calentar las demás, pero el job falla para reintentarse', async () => {
    const buena = jest.fn(() => Promise.resolve({ filas: 1 }));
    registro.registrar(
      lectura('rota', () => Promise.reject(new Error('sin base'))),
      lectura('buena', buena),
    );
    await expect(orquestador.calentar()).rejects.toThrow(/rota/);
    expect(buena).toHaveBeenCalledTimes(1);
  });

  it('registrar el mismo nombre reemplaza la lectura en vez de duplicarla', async () => {
    const vieja = jest.fn(() => Promise.resolve({ filas: 1 }));
    const nueva = jest.fn(() => Promise.resolve({ filas: 2 }));
    registro.registrar(lectura('x', vieja));
    registro.registrar(lectura('x', nueva));
    await orquestador.calentar();
    expect(vieja).not.toHaveBeenCalled();
    expect(nueva).toHaveBeenCalledTimes(1);
  });
});
