import { jest } from '@jest/globals';
import {
  CicloEjecucion,
  mensajeDeError,
  type FalloIntento,
  type InicioIntento,
} from './ciclo-ejecucion.js';

const inicio: InicioIntento<unknown> = {
  ejecucionId: 'e1',
  intento: 1,
  desde: { estado: 'pending', intento: 0 },
};
const fallo: FalloIntento<unknown> = {
  ejecucionId: 'e1',
  intento: 1,
  desde: ['running'],
  mensaje: 'falló',
};

function preparar(reservado = true) {
  const pasosDados: string[] = [];
  const registro = {
    iniciar: jest.fn(() => {
      pasosDados.push('iniciar');
      return Promise.resolve(reservado);
    }),
    fallar: jest.fn(() => {
      pasosDados.push('fallar');
      return Promise.resolve();
    }),
  };
  return { pasosDados, registro, ciclo: new CicloEjecucion(registro) };
}

const pasos = (pasosDados: string[]) => ({
  procesar: () => {
    pasosDados.push('procesar');
    return Promise.resolve(21);
  },
  publicar: (preparado: number) => {
    pasosDados.push('publicar');
    return preparado * 2;
  },
  desenlace: (error: unknown) => ({ fallo, lanzar: error }),
});

describe('CicloEjecucion', () => {
  it('reserva, procesa y publica en ese orden', async () => {
    const { ciclo, pasosDados, registro } = preparar();
    await expect(ciclo.ejecutar(inicio, pasos(pasosDados))).resolves.toBe(42);
    expect(pasosDados).toEqual(['iniciar', 'procesar', 'publicar']);
    expect(registro.iniciar).toHaveBeenCalledWith(inicio);
  });

  it('no procesa un intento que no pudo reservar', async () => {
    const { ciclo, pasosDados } = preparar(false);
    await expect(
      ciclo.ejecutar(inicio, pasos(pasosDados)),
    ).resolves.toBeUndefined();
    expect(pasosDados).toEqual(['iniciar']);
  });

  it('permite que la fuente rechace un intento reemplazado', async () => {
    const { ciclo, pasosDados } = preparar(false);
    await expect(
      ciclo.ejecutar(inicio, {
        ...pasos(pasosDados),
        reemplazada: () => {
          throw new Error('cambió');
        },
      }),
    ).rejects.toThrow('cambió');
  });

  it('registra el fallo y lanza el error que decide la fuente', async () => {
    const { ciclo, pasosDados, registro } = preparar();
    await expect(
      ciclo.ejecutar(inicio, {
        ...pasos(pasosDados),
        publicar: () => {
          throw new Error('publicación');
        },
        desenlace: () => ({ fallo, lanzar: new Error('traducido') }),
      }),
    ).rejects.toThrow('traducido');
    expect(registro.fallar).toHaveBeenCalledWith(fallo);
  });

  it('no escribe nada si la fuente deja el reintento a la cola', async () => {
    const { ciclo, pasosDados, registro } = preparar();
    const transitorio = new Error('transitorio');
    await expect(
      ciclo.ejecutar(inicio, {
        ...pasos(pasosDados),
        procesar: () => Promise.reject(transitorio),
        desenlace: (error) => ({ lanzar: error }),
      }),
    ).rejects.toBe(transitorio);
    expect(registro.fallar).not.toHaveBeenCalled();
  });

  it('acota el mensaje que se guarda en la ejecución', () => {
    expect(mensajeDeError(new Error('x'.repeat(600)), 'otro')).toHaveLength(
      500,
    );
    expect(mensajeDeError('texto', 'otro')).toBe('otro');
  });
});
