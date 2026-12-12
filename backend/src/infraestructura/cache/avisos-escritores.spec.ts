import { escribirCatalogo } from '../../catalogo/compartido/escritura-catalogo.js';
import type { Database, Transaction } from '../postgres/db.js';
import { alCambiar, type DominioCache } from './cambios-publicados.js';
import { mockBloqueo } from '../../../test/helpers/prisma-mock.js';

describe('Avisos de cambio tras el commit', () => {
  const eventos: string[] = [];
  let baja: () => void;
  beforeEach(() => {
    eventos.length = 0;
    baja = alCambiar((dominio: DominioCache) => {
      eventos.push(`aviso:${dominio}`);
      return Promise.resolve();
    });
  });
  afterEach(() => baja());

  /** Base falsa: registra cuándo se confirma la transacción. */
  const baseFalsa = () => {
    const tx = mockBloqueo() as unknown as Transaction;
    return {
      transaction: async <T>(trabajo: (t: Transaction) => Promise<T>) => {
        const resultado = await trabajo(tx);
        eventos.push('commit');
        return resultado;
      },
    } as unknown as Database;
  };

  it('escribirCatalogo avisa después de confirmar, no antes', async () => {
    await escribirCatalogo(baseFalsa(), () => {
      eventos.push('trabajo');
      return Promise.resolve();
    });
    expect(eventos).toEqual(['trabajo', 'commit', 'aviso:catalogo']);
  });

  it('escribirCatalogo no avisa si la transacción falla', async () => {
    await expect(
      escribirCatalogo(baseFalsa(), () =>
        Promise.reject(new Error('fallo de escritura')),
      ),
    ).rejects.toThrow('fallo de escritura');
    expect(eventos).toEqual([]);
  });
});
