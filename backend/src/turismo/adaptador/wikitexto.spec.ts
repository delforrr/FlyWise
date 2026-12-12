import { fixtureTurismo } from '../../../test/helpers/fixtures-turismo.js';
import {
  extraerArchivos,
  extraerIntroduccion,
  extraerListados,
  extraerParrafos,
  limpiarWikitexto,
  seccionesNivel2,
} from './wikitexto.js';

const sinUbicacion = { lat: null, lon: null };

describe('seccionesNivel2', () => {
  it('separa las secciones de nivel 2 e incluye sus subsecciones', () => {
    const secciones = seccionesNivel2(
      'Intro\n== Ver ==\nA\n=== Museos ===\nB\n== Hacer ==\nC\n',
    );
    expect([...secciones.keys()]).toEqual(['ver', 'hacer']);
    expect(secciones.get('ver')).toContain('=== Museos ===');
    expect(secciones.get('hacer')?.trim()).toBe('C');
  });
});

describe('limpiarWikitexto', () => {
  it('quita enlaces, negritas, referencias, plantillas y HTML', () => {
    expect(
      limpiarWikitexto(
        "El '''[[Museo del Prado|Prado]]''' {{precio|10}}<ref>x</ref> tiene <b>obras</b> de [[Goya]] y [https://e.org web].",
      ),
    ).toBe('El Prado tiene obras de Goya y web.');
  });

  it('quita archivos con enlaces en el epígrafe, tablas y entidades', () => {
    expect(
      limpiarWikitexto(
        'A [[Archivo:x.jpg|thumb|Vista de [[Madrid]]]] B {| class="t"\n| celda\n|} la llanura &mdash;la Pampa&mdash;',
      ),
    ).toBe('A B la llanura —la Pampa—');
  });

  it('no deja espacios ante la puntuación ni paréntesis vacíos donde había plantillas', () => {
    expect(
      limpiarWikitexto(
        "Moscú (en ruso {{lang|ru|Москва}}: Москва, ''Moskva'' ) es la capital {{IPA|x}}. París y --con 3 millones-- sus suburbios ({{convert|1|km}}) .",
      ),
    ).toBe(
      'Moscú (en ruso: Москва, Moskva) es la capital. París y — con 3 millones — sus suburbios.',
    );
  });
});

describe('extraerListados', () => {
  it('lee plantillas en español con descripción, url y coordenadas', () => {
    const seccion = `* {{ver
| nombre=Museo del Prado| url =http://www.museodelprado.es/| lat = 40.4138 | long = -3.6925
| descripción=Pinacoteca con obras de [[Velázquez|Velázquez]] y Goya.
}}
* {{listado | nombre = Museo Sorolla | tipo = museo | descripción = Casa del pintor. }}`;
    expect(extraerListados(seccion, 8)).toEqual([
      {
        nombre: 'Museo del Prado',
        descripcion: 'Pinacoteca con obras de Velázquez y Goya.',
        url: 'http://www.museodelprado.es/',
        lat: 40.4138,
        lon: -3.6925,
        archivo: null,
        wikidata: null,
      },
      {
        nombre: 'Museo Sorolla',
        descripcion: 'Casa del pintor.',
        url: null,
        ...sinUbicacion,
        archivo: null,
        wikidata: null,
      },
    ]);
  });

  it('descarta coordenadas incompletas o fuera de rango', () => {
    const [a, b] = extraerListados(
      '{{comer|nombre=A|lat=40.1|long=}}{{comer|nombre=B|lat=95|long=10}}',
      8,
    );
    expect(a).toMatchObject(sinUbicacion);
    expect(b).toMatchObject(sinUbicacion);
  });

  it('lee plantillas en inglés y no confunde los | de enlaces internos', () => {
    const [listado] = extraerListados(
      '* {{see | name=[[Cabildo|The Cabildo]] | content=Colonial [[town hall|hall]]. | url=javascript:alert(1)}}',
      8,
    );
    expect(listado).toEqual({
      nombre: 'The Cabildo',
      descripcion: 'Colonial hall.',
      url: null,
      ...sinUbicacion,
      archivo: null,
      wikidata: null,
    });
  });

  it('lee la foto y la entidad de Wikidata del listado, solo si son válidas', () => {
    const [prado, sorolla, otro] = extraerListados(
      [
        '{{ver|nombre=Prado|imagen=Archivo:Museo del Prado 2016.jpg|wikidata=q160112}}',
        '{{see|name=Sorolla|image=Sorolla.svg|wikidata=Q460889}}',
        '{{see|name=Otro|image=|wikidata=no-es-id}}',
      ].join('\n'),
      8,
    );
    expect(prado).toMatchObject({
      archivo: 'Museo del Prado 2016.jpg',
      wikidata: 'Q160112',
    });
    // Un vector no es una foto: queda la entidad para buscarle una.
    expect(sorolla).toMatchObject({ archivo: null, wikidata: 'Q460889' });
    expect(otro).toMatchObject({ archivo: null, wikidata: null });
  });

  it('ignora otras plantillas, descarta repetidos y respeta el límite', () => {
    const seccion = [
      '{{mapframe}}',
      '* {{ver | nombre=Uno}}',
      '* {{ver | nombre=uno}}',
      '* {{ver | nombre=Dos}}',
      '* {{ver | nombre=Tres}}',
    ].join('\n');
    expect(extraerListados(seccion, 2).map((l) => l.nombre)).toEqual([
      'Uno',
      'Dos',
    ]);
  });

  it('sin plantillas usa las viñetas en negrita', () => {
    const seccion = "* '''Plaza Mayor''' – centro histórico.\n* texto suelto";
    expect(extraerListados(seccion, 8)).toEqual([
      {
        nombre: 'Plaza Mayor',
        descripcion: 'centro histórico.',
        url: null,
        ...sinUbicacion,
      },
    ]);
  });

  it('recorta descripciones largas en un límite de palabra', () => {
    const [listado] = extraerListados(
      `{{ver|nombre=X|descripción=${'palabra '.repeat(80)}}}`,
      8,
    );
    expect(listado.descripcion!.length).toBeLessThanOrEqual(281);
    expect(listado.descripcion!.endsWith('palabra…')).toBe(true);
  });
});

describe('extraerParrafos', () => {
  it('devuelve la prosa sin títulos, viñetas, tablas ni plantillas', () => {
    const seccion = [
      'Cuidado con los arrebatos en el transporte público.',
      '',
      '=== Salud ===',
      '* viñeta suelta',
      '{| class="t"\n| Policía: 101\n|}',
      '',
      'Use agua embotellada si no está seguro de la red local.',
    ].join('\n');
    expect(extraerParrafos(seccion, 4)).toEqual([
      'Cuidado con los arrebatos en el transporte público.',
      'Use agua embotellada si no está seguro de la red local.',
    ]);
  });
});

describe('extraerIntroduccion', () => {
  it('prefiere el parámetro intro de la cabecera de es.wikivoyage', () => {
    const texto =
      "''No confundir con la provincia.''\n{{top\n|intro=La '''ciudad''' es la capital del país.\n}}\n== Comprender ==\nx";
    expect(extraerIntroduccion(texto)).toBe(
      'La ciudad es la capital del país.',
    );
  });

  it('sin cabecera usa la prosa anterior a la primera sección', () => {
    const texto =
      "{{pagebanner|X.jpg}}\n'''Ciudad''' is the capital and a cultural hub of the country.\n\n==Understand==\nx";
    expect(extraerIntroduccion(texto)).toBe(
      'Ciudad is the capital and a cultural hub of the country.',
    );
  });

  it('null si no hay texto útil', () => {
    expect(extraerIntroduccion('{{top}}\n== Ver ==\nx')).toBeNull();
  });
});

describe('extraerArchivos', () => {
  it('lee las imágenes del artículo real con su leyenda y sin opciones de formato', () => {
    const { parse } = fixtureTurismo('wikivoyage-madrid-es') as {
      parse: { wikitext: string };
    };
    const archivos = extraerArchivos(parse.wikitext, 3);
    expect(archivos).toEqual([
      { archivo: 'Madrid-1758045.jpg', leyenda: 'Museo del Prado' },
      {
        archivo: "Generation of '27 (15905145281).jpg",
        leyenda: 'Interior del Museo Reina Sofía',
      },
      {
        archivo: 'Parque del Retiro (26349390490).jpg',
        leyenda: 'Jóvenes en el parque del Retiro',
      },
    ]);
  });

  it('respeta enlaces en la leyenda, quita repetidos y acepta archivos sin leyenda', () => {
    const texto =
      '[[File:Retiro_park.jpg|thumb|upright=1.2|Vista del [[Retiro|parque]]]]\n' +
      '[[Image:Retiro park.jpg|thumb]]\n[[Archivo:Plaza.jpg|300px|derecha]]\n[[Madrid]]';
    expect(extraerArchivos(texto, 10)).toEqual([
      { archivo: 'Retiro park.jpg', leyenda: 'Vista del parque' },
      { archivo: 'Plaza.jpg', leyenda: null },
    ]);
  });
});
