import { fixtureTurismo } from '../../../test/helpers/fixtures-turismo.js';
import { ErrorFuente, type PedirJson } from './pedir-json.js';
import { buscarGuia } from './wikivoyage.js';

/** Simula la API: responde según el idioma y el título pedidos. */
function api(paginas: Record<string, unknown>) {
  const pedidos: string[] = [];
  const pedir: PedirJson = (url) => {
    const u = new URL(url);
    const clave = `${u.hostname.split('.')[0]}:${u.searchParams.get('page')}`;
    pedidos.push(clave);
    const pagina = paginas[clave];
    if (pagina instanceof Error) return Promise.reject(pagina);
    return Promise.resolve(pagina ?? { error: { code: 'missingtitle' } });
  };
  return { pedir, pedidos };
}

const parse = (title: string, wikitext: string, properties = {}) => ({
  parse: { title, wikitext, properties },
});
const lugar = { ciudad: 'Córdoba', paisEs: 'Argentina', paisEn: 'Argentina' };

describe('buscarGuia', () => {
  it('lee una guía real en español: intro, secciones con coordenadas y prosa de Seguridad', async () => {
    const { pedir, pedidos } = api({
      'es:Madrid': fixtureTurismo('wikivoyage-madrid-es'),
    });
    const guia = await buscarGuia(
      {
        ciudad: 'Madrid',
        paisEs: 'España',
        paisEn: 'Spain',
        articulos: { es: 'Madrid', en: null },
      },
      pedir,
    );
    expect(pedidos).toEqual(['es:Madrid']);
    expect(guia).toMatchObject({
      idioma: 'es',
      titulo: 'Madrid',
      url: 'https://es.wikivoyage.org/wiki/Madrid',
      licencia: 'CC BY-SA 4.0',
    });
    expect(guia!.introduccion).toMatch(/^Madrid es la capital/);
    expect(guia!.secciones.map((s) => s.clave)).toEqual([
      'ver',
      'comer',
      'salir',
      'seguridad',
    ]);
    expect(guia!.secciones[0].listados[0]).toMatchObject({
      nombre: 'Museo del Prado',
      lat: 40.413888888889,
      lon: -3.6925,
    });
    const seguridad = guia!.secciones.find((s) => s.clave === 'seguridad')!;
    expect(seguridad.listados).toEqual([]);
    expect(seguridad.parrafos[0]).toMatch(/criminalidad/);
  });

  it('la galería toma las fotos de las secciones turísticas, sin planos', async () => {
    const wikitexto = [
      '{{Top}}\n[[File:Vista.jpg|thumb|Vista general]]\nX es una ciudad con museos, parques y mercados que se recorren a pie.',
      '== Llegar ==\n[[File:Tren.jpg|thumb|Estación]]',
      '== Ver ==\n[[File:Museo.jpg|thumb|Museo]]\n[[File:Plano del metro.png|thumb|Metro]]',
      '== Comer ==\n[[File:Plato.jpg|thumb|Plato típico]]',
    ].join('\n');
    const pedir = jest.fn(() =>
      Promise.resolve({ parse: { title: 'X', wikitext: wikitexto } }),
    );
    const guia = await buscarGuia(
      { ciudad: 'X', paisEs: 'Y', paisEn: null, articulos: { es: 'X' } },
      pedir,
    );
    expect(guia?.archivos?.map((a) => a.archivo)).toEqual([
      'Vista.jpg',
      'Museo.jpg',
      'Plato.jpg',
    ]);
  });

  it('cae al inglés rotulado si el español no tiene listados', async () => {
    const { pedir, pedidos } = api({
      'es:Buenos Aires': parse('Buenos Aires', '{{top|intro=Capital.}}'),
      'en:Buenos Aires': fixtureTurismo('wikivoyage-buenos-aires-en'),
    });
    const guia = await buscarGuia(
      {
        ciudad: 'Buenos Aires',
        paisEs: 'Argentina',
        paisEn: 'Argentina',
        articulos: { es: 'Buenos Aires', en: 'Buenos Aires' },
      },
      pedir,
    );
    expect(pedidos).toEqual(['es:Buenos Aires', 'en:Buenos Aires']);
    expect(guia?.idioma).toBe('en');
    expect(guia?.introduccion).toMatch(/^Buenos Aires is the capital/);
  });

  it('sin enlaces de Wikidata prueba el título desambiguado y salta desambiguaciones', async () => {
    const { pedir, pedidos } = api({
      'es:Córdoba': parse('Córdoba', 'Córdoba puede referirse a…', {
        disambiguation: '',
      }),
      'en:Córdoba (Argentina)': parse(
        'Córdoba (Argentina)',
        '== See ==\n* {{see|name=Jesuit Block}}',
      ),
    });
    const guia = await buscarGuia(lugar, pedir);
    expect(guia).toMatchObject({ idioma: 'en', titulo: 'Córdoba (Argentina)' });
    expect(pedidos).toEqual([
      'es:Córdoba (Argentina)',
      'es:Córdoba',
      'en:Córdoba (Argentina)',
    ]);
  });

  it('si ninguna tiene listados devuelve la que tiene texto, y null si no hay artículo', async () => {
    const soloTexto = api({
      'es:Córdoba': parse('Córdoba', 'Una ciudad serrana del centro del país.'),
    });
    expect(await buscarGuia(lugar, soloTexto.pedir)).toMatchObject({
      idioma: 'es',
      secciones: [],
    });
    expect(
      await buscarGuia({ ...lugar, paisEn: null }, api({}).pedir),
    ).toBeNull();
  });

  it('con un enlace de Wikidata vacío no adivina títulos en ese idioma', async () => {
    const { pedir, pedidos } = api({});
    await buscarGuia({ ...lugar, articulos: { es: null, en: null } }, pedir);
    expect(pedidos).toEqual([]);
  });

  it('una falla de la fuente se propaga: no se confunde con «sin guía»', async () => {
    const caida = new ErrorFuente('HTTP 429', true, 60);
    await expect(
      buscarGuia(lugar, api({ 'es:Córdoba (Argentina)': caida }).pedir),
    ).rejects.toBe(caida);
    await expect(
      buscarGuia(
        lugar,
        api({ 'es:Córdoba (Argentina)': { error: { code: 'ratelimited' } } })
          .pedir,
      ),
    ).rejects.toBeInstanceOf(ErrorFuente);
  });
});
