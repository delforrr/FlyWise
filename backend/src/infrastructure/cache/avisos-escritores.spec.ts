import { jest } from '@jest/globals';
import { escribirCatalogo } from '../../catalogos/catalog-state.js';
import { MetricsService } from '../../metrics/metrics.service.js';
import type { Database, Transaction } from '../postgres/db.js';
import type { PrismaService } from '../postgres/prisma.service.js';
import { alCambiar, type DominioCache } from './cambios-publicados.js';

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
    const tx = {
      orm: {
        public: {
          BloqueoTransaccional: {
            where: () => ({
              forUpdate: () => ({ firstOrThrow: () => Promise.resolve({}) }),
            }),
          },
        },
      },
    } as unknown as Transaction;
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

  it('recalcularPendientes avisa por cada lote confirmado y no si no hubo cambios', async () => {
    const transaction = jest
      .fn<() => Promise<number>>()
      .mockResolvedValueOnce(0);
    const metricas = new MetricsService({
      db: { transaction },
    } as unknown as PrismaService);
    expect(await metricas.recalcularPendientes()).toBe(0);
    expect(eventos).toEqual([]);

    transaction.mockResolvedValueOnce(3);
    expect(await metricas.recalcularPendientes()).toBe(3);
    expect(eventos).toEqual(['aviso:metricas']);
  });
});
