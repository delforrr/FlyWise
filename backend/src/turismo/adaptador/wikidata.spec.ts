import { fixtureTurismo } from '../../../test/helpers/fixtures-turismo.js';
import {
  consultaCiudades,
  elegirCiudad,
  leerPunto,
  nombreComparable,
  urlConsultaCiudades,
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
