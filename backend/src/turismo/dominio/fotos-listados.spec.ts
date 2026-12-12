import {
  archivosDeListados,
  entidadesSinArchivo,
  LISTADOS_CON_FOTO,
  listadosConFotos,
} from './fotos-listados.js';

const listado = (
  nombre: string,
  archivo: string | null = null,
  wikidata: string | null = null,
) => ({ nombre, archivo, wikidata });

describe('fotos de los listados', () => {
  const secciones = [
    {
      listados: [
        listado('Prado', 'museo_del_prado.jpg', 'Q1'),
        listado('Sorolla', null, 'Q2'),
        listado('Sin nada'),
        ...Array.from({ length: LISTADOS_CON_FOTO }, (_, i) =>
          listado(`Oculto ${i}`, null, `Q9${i}`),
        ),
      ],
    },
    { listados: [listado('Retiro', null, 'Q2')] },
  ];

  it('pide a Wikidata solo las entidades visibles sin archivo propio, sin repetir', () => {
    // Visibles: los 8 primeros de cada sección; «Prado» ya trae su archivo.
    expect(entidadesSinArchivo(secciones)).toEqual([
      'Q2',
      'Q90',
      'Q91',
      'Q92',
      'Q93',
      'Q94',
    ]);
  });

  it('resuelve el archivo propio o el de la entidad, normalizado y sin repetir', () => {
    expect(
      archivosDeListados(secciones, { Q2: 'Sorolla.jpg', Q90: 'sorolla.jpg' }),
    ).toEqual(['Museo del prado.jpg', 'Sorolla.jpg']);
  });

  it('cada listado visible lleva su foto y pierde las claves internas', () => {
    const foto = { url: 'https://x/p.jpg' };
    const [prado, sorolla, nada] = listadosConFotos(
      secciones[0].listados,
      { Q2: 'Falta.jpg' },
      { 'Museo del prado.jpg': foto },
    );
    expect(prado).toEqual({ nombre: 'Prado', imagen: foto });
    // La entidad tiene foto pero Commons no la devolvió apta.
    expect(sorolla).toEqual({ nombre: 'Sorolla', imagen: null });
    expect(nada).toEqual({ nombre: 'Sin nada', imagen: null });
  });
});
