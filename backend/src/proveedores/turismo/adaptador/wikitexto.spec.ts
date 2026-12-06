import {
  extraerListados,
  limpiarWikitexto,
  seccionesNivel2,
} from './wikitexto.js';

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
});

describe('extraerListados', () => {
  it('lee plantillas de listado en español con descripción y url', () => {
    const seccion = `* {{ver
| nombre=Museo del Prado| url =http://www.museodelprado.es/| lat = 40.4
| descripción=Pinacoteca con obras de [[Velázquez|Velázquez]] y Goya.
}}
* {{listado | nombre = Museo Sorolla | tipo = museo | descripción = Casa del pintor. }}`;
    expect(extraerListados(seccion, 8)).toEqual([
      {
        nombre: 'Museo del Prado',
        descripcion: 'Pinacoteca con obras de Velázquez y Goya.',
        url: 'http://www.museodelprado.es/',
      },
      { nombre: 'Museo Sorolla', descripcion: 'Casa del pintor.', url: null },
    ]);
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
    });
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
      { nombre: 'Plaza Mayor', descripcion: 'centro histórico.', url: null },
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
