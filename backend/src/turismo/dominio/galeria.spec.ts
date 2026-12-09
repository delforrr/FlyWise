import {
  armarGaleria,
  candidatasGaleria,
  FOTOS_GALERIA,
  tituloArchivo,
} from './galeria.js';

describe('galería del destino', () => {
  it('normaliza el título como MediaWiki', () => {
    expect(tituloArchivo(' plaza_mayor.jpg ')).toBe('Plaza mayor.jpg');
  });

  it('suma la foto de Wikidata, sin repetir y sin la portada', () => {
    expect(
      candidatasGaleria({
        articulo: [
          { archivo: 'retiro.jpg', leyenda: 'Retiro' },
          { archivo: 'Portada_madrid.jpg', leyenda: 'Portada' },
          { archivo: 'Retiro.jpg', leyenda: 'Otra vez' },
        ],
        fotoWikidata: 'Prado.jpg',
        portada: 'Portada madrid.jpg',
      }),
    ).toEqual([
      { archivo: 'Retiro.jpg', leyenda: 'Retiro' },
      { archivo: 'Prado.jpg', leyenda: null },
    ]);
  });

  it('muestra las aceptadas por Commons, en orden y hasta el máximo', () => {
    const candidatas = Array.from({ length: 12 }, (_, i) => ({
      archivo: `F${i}.jpg`,
      leyenda: `L${i}`,
    }));
    const fotos = Object.fromEntries(
      candidatas
        .filter((_, i) => i !== 1)
        .map(({ archivo }) => [archivo, { url: archivo }]),
    );
    const galeria = armarGaleria(candidatas, fotos);
    expect(galeria).toHaveLength(FOTOS_GALERIA);
    expect(galeria.slice(0, 2)).toEqual([
      { url: 'F0.jpg', leyenda: 'L0' },
      { url: 'F2.jpg', leyenda: 'L2' },
    ]);
  });
});
