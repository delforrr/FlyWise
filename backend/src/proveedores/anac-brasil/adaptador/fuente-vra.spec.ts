import {
  archivoCsvVra,
  ultimoPeriodoPublicadoVra,
  urlCarpetaVra,
  urlCsvVra,
} from './fuente-vra.js';

const listado = (archivo: string) =>
  `<a href="../">../</a><a href="${archivo}">${archivo}</a><a href="VRA_202610.json">json</a>`;

describe('fuente VRA', () => {
  it('arma la carpeta del mes con el nombre en portugués', () => {
    expect(urlCarpetaVra('2026-03')).toMatch(
      /\/Voo%20Regular%20Ativo%20%28VRA%29\/2026\/03%20-%20Mar%C3%A7o\/$/,
    );
  });

  it('toma el único CSV del listado, cualquiera sea su nombre', () => {
    expect(archivoCsvVra(listado('VRA_20264.csv'))).toBe('VRA_20264.csv');
    expect(archivoCsvVra('<a href="../">../</a>')).toBeNull();
  });

  it('busca hacia atrás el último mes con CSV', async () => {
    const listar = jest.fn((url: string) =>
      Promise.resolve(
        url.includes('10%20-%20Outubro')
          ? listado('VRA_202610.csv')
          : url.includes('Novembro')
            ? ''
            : null,
      ),
    );
    expect(await ultimoPeriodoPublicadoVra('2026-11', listar)).toBe('2026-10');
    expect(await urlCsvVra('2026-10', listar)).toMatch(
      /10%20-%20Outubro\/VRA_202610\.csv$/,
    );
    expect(
      await ultimoPeriodoPublicadoVra(
        '2026-11',
        () => Promise.resolve(null),
        3,
      ),
    ).toBeNull();
  });
});
