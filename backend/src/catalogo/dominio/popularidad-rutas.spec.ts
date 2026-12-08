import {
  rankingPorRegiones,
  sentidosDe,
  type ParPopular,
} from './popularidad-rutas.js';

const par = (
  codigo: string,
  pais: string,
  aerolineas: number,
  otroPais = pais,
): ParPopular => {
  const aeropuerto = (id: string, codigoIso: string) => ({
    id,
    codigo: id,
    iata: id,
    paisId: codigoIso,
    codigoIso,
    conexiones: 1,
  });
  return {
    a: aeropuerto(`${codigo}-a`, pais),
    b: aeropuerto(`${codigo}-b`, otroPais),
    aerolineas,
    ida: true,
    vuelta: false,
  };
};

const codigos = (pares: ParPopular[]) =>
  pares.map(({ a }) => a.codigo.replace('-a', ''));

describe('rankingPorRegiones', () => {
  it('reparte el top entre regiones aunque una concentre las aerolíneas', () => {
    const europa = [1, 2, 3].map((n) => par(`eu${n}`, 'ES', 20 - n));
    const ranking = rankingPorRegiones([
      ...europa,
      par('ar', 'AR', 2),
      par('jp', 'JP', 2),
      par('largo', 'ES', 3, 'AR'),
    ]);

    expect(codigos(ranking.slice(0, 4))).toEqual(['ar', 'largo', 'eu1', 'jp']);
  });

  it('alterna los domésticos de EE. UU. con el resto de América', () => {
    const ranking = rankingPorRegiones([
      par('us1', 'US', 9),
      par('us2', 'US', 8),
      par('ar', 'AR', 2),
      par('br', 'BR', 1),
    ]);

    expect(codigos(ranking)).toEqual(['ar', 'us1', 'br', 'us2']);
  });

  it('solo ofrece los sentidos con ruta', () => {
    expect(sentidosDe(par('x', 'AR', 1))).toEqual([
      { origenId: 'x-a', destinoId: 'x-b' },
    ]);
  });
});
