import { buscarGuia, type PedirJson } from './wikivoyage.js';

/** Simula la API: responde según el idioma y el título pedidos. */
function api(paginas: Record<string, string>): {
  pedir: PedirJson;
  pedidos: string[];
} {
  const pedidos: string[] = [];
  const pedir: PedirJson = (url) => {
    const u = new URL(url);
    const clave = `${u.hostname.split('.')[0]}:${u.searchParams.get('page')}`;
    pedidos.push(clave);
    const wikitext = paginas[clave];
    return Promise.resolve(
      wikitext === undefined
        ? { error: { code: 'missingtitle' } }
        : { parse: { title: clave.split(':')[1], wikitext } },
    );
  };
  return { pedir, pedidos };
}

const lugar = { ciudad: 'Córdoba', paisEs: 'Argentina', paisEn: 'Argentina' };

describe('buscarGuia', () => {
  it('prefiere el artículo desambiguado por país en español', async () => {
    const { pedir, pedidos } = api({
      'es:Córdoba (Argentina)':
        '== Ver ==\n* {{ver|nombre=Cabildo}}\n== Hacer ==\n* {{hacer|nombre=Caminar}}',
    });
    const guia = await buscarGuia(lugar, pedir);
    expect(guia).toMatchObject({
      idioma: 'es',
      titulo: 'Córdoba (Argentina)',
      url: 'https://es.wikivoyage.org/wiki/C%C3%B3rdoba_(Argentina)',
      ver: [{ nombre: 'Cabildo' }],
      hacer: [{ nombre: 'Caminar' }],
      licencia: 'CC BY-SA 4.0',
    });
    expect(pedidos).toEqual(['es:Córdoba (Argentina)']);
  });

  it('salta desambiguaciones y cae al inglés si el español no tiene Ver ni Hacer', async () => {
    const { pedir, pedidos } = api({
      'es:Córdoba': 'Córdoba puede referirse a...',
      'en:Córdoba': '== See ==\n* {{see|name=Jesuit Block}}',
    });
    const guia = await buscarGuia(lugar, pedir);
    expect(guia).toMatchObject({
      idioma: 'en',
      ver: [{ nombre: 'Jesuit Block' }],
      hacer: [],
    });
    expect(pedidos).toEqual([
      'es:Córdoba (Argentina)',
      'es:Córdoba',
      'en:Córdoba (Argentina)',
      'en:Córdoba',
    ]);
  });

  it('sin nombre del país en inglés prueba solo la ciudad y devuelve null si nada sirve', async () => {
    const { pedir, pedidos } = api({});
    expect(await buscarGuia({ ...lugar, paisEn: null }, pedir)).toBeNull();
    expect(pedidos).toEqual([
      'es:Córdoba (Argentina)',
      'es:Córdoba',
      'en:Córdoba',
    ]);
  });
});
