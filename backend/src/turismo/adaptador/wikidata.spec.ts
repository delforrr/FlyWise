import { fixtureTurismo } from '../../../test/helpers/fixtures-turismo.js';
import {
  consultaCiudades,
  elegirCiudad,
  leerPunto,
  nombreComparable,
  urlConsultaCiudades,
  interpretarImagenesEntidades,
  interpretarSitelinks,
  urlImagenesEntidades,
  urlSitelinksEntidades,
} from './wikidata.js';

describe('consultaCiudades', () => {
  it('interpola solo códigos IATA válidos', () => {
    const consulta = consultaCiudades(['EZE', 'AEP', '"} DROP', 'ab']);
    expect(consulta).toContain('VALUES ?iata { "EZE" "AEP" }');
    expect(consulta).not.toContain('DROP');
  });

  it('pide JSON al servicio SPARQL de Wikidata', () => {
    const url = new URL(urlConsultaCiudades(['EZE']));
    expect(url.origin).toBe('https://query.wikidata.org');
    expect(url.searchParams.get('format')).toBe('json');
  });
});

describe('elegirCiudad', () => {
  it('interpreta la respuesta real de Buenos Aires (EZE y AEP)', () => {
    const ciudad = elegirCiudad(
      fixtureTurismo('wikidata-ciudades'),
      'Buenos Aires',
    );
    expect(ciudad).toEqual({
      id: 'Q1486',
      nombre: 'Buenos Aires',
      iatas: ['AEP', 'EZE'],
      coordenadas: { lat: -34.599722222, lon: -58.381944444 },
      archivoPortada: 'Buenos Aires banner.jpg',
      archivoFoto: 'Vista aérea de la Plaza del Congreso 10.jpg',
      articulos: { es: 'Buenos Aires', en: 'Buenos Aires' },
      iso3: 'ARG',
      datos: {
        monedas: [{ nombre: 'peso argentino convertible', codigo: 'ARS' }],
        idiomas: ['español'],
        // La ciudad no declara huso: se usa el del país.
        husos: ['UTC−3'],
        enchufes: ['enchufe europeo', 'AS/NZS 3112'],
        prefijo: '+54',
      },
    });
  });

  it('la foto de tarjeta prefiere un JPG o PNG a un GIF o SVG', () => {
    const respuesta = fixtureTurismo('wikidata-ciudades') as {
      results: { bindings: Record<string, { value: string } | undefined>[] };
    };
    const [fila] = respuesta.results.bindings;
    const ruta = 'http://commons.wikimedia.org/wiki/Special:FilePath/';
    fila.fotos = {
      value: `${ruta}West%20chicago.gif|${ruta}Chicago%20aerial.jpg`,
    };
    expect(elegirCiudad(respuesta, 'Buenos Aires')?.archivoFoto).toBe(
      'Chicago aerial.jpg',
    );
    fila.fotos = { value: `${ruta}Mapa.svg` };
    delete fila.portada;
    const soloSvg = elegirCiudad(respuesta, 'Buenos Aires');
    // Sin foto de mapa de bits no hay tarjeta con imagen; la portada usa lo que haya.
    expect(soloSvg?.archivoFoto).toBeNull();
    expect(soloSvg?.archivoPortada).toBe('Mapa.svg');
  });

  it('a igualdad de aeropuertos gana la del principal aunque el nombre no coincida', () => {
    const respuesta = fixtureTurismo('wikidata-newark') as {
      results: { bindings: Record<string, { value: string }>[] };
    };
    const [primera, segunda] = respuesta.results.bindings;
    primera.iatas.value = 'HHN';
    segunda.iatas.value = 'FRA';
    for (const fila of [primera, segunda]) delete fila.articuloEs;
    expect(elegirCiudad(respuesta, 'Frankfurt am Main', 'FRA')?.nombre).toBe(
      segunda.nombre.value,
    );
    expect(elegirCiudad(respuesta, 'Frankfurt am Main', 'HHN')?.nombre).toBe(
      primera.nombre.value,
    );
  });

  it('entre varias ciudades servidas elige la que coincide con el catálogo', () => {
    const ciudad = elegirCiudad(fixtureTurismo('wikidata-newark'), 'Newark');
    expect(ciudad?.nombre).toBe('Newark');
    expect(ciudad?.articulos).toEqual({ es: 'Newark', en: 'Newark' });
  });

  it('la que sirve a más aeropuertos gana sobre el nombre', () => {
    const respuesta = fixtureTurismo('wikidata-newark') as {
      results: { bindings: Record<string, { value: string }>[] };
    };
    for (const fila of respuesta.results.bindings)
      if (fila.nombre.value === 'Nueva York') fila.iatas.value = 'EWR|JFK';
    expect(elegirCiudad(respuesta, 'Newark')?.nombre).toBe('Nueva York');
  });

  it('tolera respuestas vacías o mal formadas', () => {
    expect(elegirCiudad(null, 'X')).toBeNull();
    expect(elegirCiudad({ results: { bindings: [{}] } }, 'X')).toBeNull();
  });
});

describe('utilidades', () => {
  it('leerPunto valida el rango y el formato', () => {
    expect(leerPunto('Point(-58.38 -34.6)')).toEqual({
      lat: -34.6,
      lon: -58.38,
    });
    expect(leerPunto('Point(10 95)')).toBeNull();
    expect(leerPunto(null)).toBeNull();
  });

  it('nombreComparable ignora tildes, mayúsculas y paréntesis', () => {
    expect(nombreComparable('São Paulo (Guarulhos)')).toBe('sao paulo');
  });
});

describe('imágenes de entidades', () => {
  it('solo interpola identificadores Q válidos', () => {
    const consulta = new URL(
      urlImagenesEntidades(['Q160112', 'Q1} DROP', 'x']),
    ).searchParams.get('query');
    expect(consulta).toContain('VALUES ?item { wd:Q160112 }');
    expect(consulta).not.toContain('DROP');
  });

  it('devuelve el archivo de cada entidad con foto', () => {
    const fila = (id: string, foto: string) => ({
      item: { value: `http://www.wikidata.org/entity/${id}` },
      foto: {
        value: `http://commons.wikimedia.org/wiki/Special:FilePath/${foto}`,
      },
    });
    expect(
      interpretarImagenesEntidades({
        results: {
          bindings: [
            fila('Q160112', 'Museo%20del%20Prado_2016.jpg'),
            fila('Q2', 'Plano.svg'),
          ],
        },
      }),
    ).toEqual({ Q160112: 'Museo del Prado 2016.jpg' });
  });
});

describe('sitelinks de entidades', () => {
  it('interpola solo identificadores Q válidos', () => {
    const consulta = new URL(
      urlSitelinksEntidades(['Q90', 'Q1} DROP']),
    ).searchParams.get('query');
    expect(consulta).toContain('VALUES ?item { wd:Q90 }');
    expect(consulta).toContain('wikibase:sitelinks');
    expect(consulta).not.toContain('DROP');
  });

  it('devuelve la cantidad por entidad y descarta valores inválidos', () => {
    const fila = (id: string, enlaces: string) => ({
      item: { value: `http://www.wikidata.org/entity/${id}` },
      enlaces: { value: enlaces },
    });
    expect(
      interpretarSitelinks({
        results: {
          bindings: [fila('Q90', '312'), fila('Q2', 'x'), fila('Q3', '0')],
        },
      }),
    ).toEqual({ Q90: 312, Q3: 0 });
    expect(interpretarSitelinks(null)).toEqual({});
  });
});
