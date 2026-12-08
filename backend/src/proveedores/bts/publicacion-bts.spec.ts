import { ultimoPeriodoPublicadoBts } from './publicacion-bts.js';
import { urlBts } from './periodo-bts.js';

describe('último mes publicado por BTS', () => {
  const publicadosHasta = (ultimo: string) => (url: string) =>
    Promise.resolve(
      ['2026-07', '2026-08', '2026-09']
        .filter((periodo) => periodo <= ultimo)
        .some((periodo) => urlBts(periodo) === url),
    );

  it('retrocede desde el mes pedido hasta el primero publicado', async () => {
    const sondeados: string[] = [];
    const publicado = (url: string) => {
      sondeados.push(url);
      return publicadosHasta('2026-09')(url);
    };
    await expect(ultimoPeriodoPublicadoBts('2026-11', publicado)).resolves.toBe(
      '2026-09',
    );
    expect(sondeados).toEqual(['2026-11', '2026-10', '2026-09'].map(urlBts));
  });

  it('cruza el cambio de año', async () => {
    const publicado = (url: string) =>
      Promise.resolve(url === urlBts('2025-12'));
    await expect(ultimoPeriodoPublicadoBts('2026-02', publicado)).resolves.toBe(
      '2025-12',
    );
  });

  it('devuelve null si ningún mes sondeado está publicado', async () => {
    await expect(
      ultimoPeriodoPublicadoBts('2026-11', () => Promise.resolve(false), 2),
    ).resolves.toBeNull();
  });

  it('propaga el error de una respuesta inesperada', async () => {
    await expect(
      ultimoPeriodoPublicadoBts('2026-11', () =>
        Promise.reject(new Error('TranStats respondió HTTP 503')),
      ),
    ).rejects.toThrow('503');
  });
});
