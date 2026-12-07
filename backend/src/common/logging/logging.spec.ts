import { readdirSync, readFileSync } from 'node:fs';
import { etiquetaDe, etiquetaDeRuta } from './etiquetas.js';
import { nivelesDe } from './logger-flywise.js';
import { aTexto, describirError, marcosDe, sanitizar } from './sanitizar.js';

describe('sanitizar', () => {
  it.each([
    ['falló: SELECT * FROM "Usuario" WHERE correo = 1', 'falló: [SQL omitido]'],
    ['insert into vuelos values (1)', '[SQL omitido]'],
    ['respuesta {"data":[{"a":1}]}', 'respuesta [JSON omitido]'],
    ['cabecera Bearer abc.def', 'cabecera Bearer [oculto]'],
    ['postgres://u:clave@db/x', 'postgres://[oculto]@db/x'],
    ['https://api.test/v1?key=abc', 'https://api.test/v1?[oculto]'],
    ['duplicado ana@correo.com', 'duplicado [correo]'],
    ['Key (iata)=(EZE) exists', 'Key (iata)=([oculto]) exists'],
  ])('limpia %s', (entrada, salida) => {
    expect(sanitizar(entrada)).toBe(salida);
  });

  it('describe un error sin sus propiedades adjuntas', () => {
    const error = Object.assign(new Error('sin conexión'), {
      code: 'ECONNREFUSED',
      query: 'SELECT 1',
    });
    expect(describirError(error)).toBe('Error (ECONNREFUSED): sin conexión');
  });

  it('oculta claves sensibles y omite lo anidado', () => {
    expect(aTexto({ id: 1, password: 'x', filas: [1] })).toBe(
      'id=1 password=[oculto]',
    );
  });

  it('conserva de la traza solo los marcos', () => {
    expect(marcosDe('Error: SELECT 1\n    at f (a.ts:1:1)')).toBe(
      '    at f (a.ts:1:1)',
    );
  });
});

describe('niveles y etiquetas', () => {
  it('omite DEBUG en producción salvo que se pida', () => {
    expect(nivelesDe(undefined, 'production')).not.toContain('debug');
    expect(nivelesDe('debug', 'production')).toContain('debug');
  });

  it('etiqueta las rutas HTTP', () => {
    expect(etiquetaDeRuta('/api/administracion/rutas')).toBe('ADMIN');
    expect(etiquetaDeRuta('/api/rutas')).toBe('MAPA');
  });

  it('asigna etiqueta a todos los Logger del código', () => {
    const raiz = new URL('../../', import.meta.url);
    const sinEtiqueta = readdirSync(raiz, { recursive: true, encoding: 'utf8' })
      .filter((ruta) => ruta.endsWith('.ts') && !ruta.endsWith('.spec.ts'))
      .flatMap((ruta) => [
        ...readFileSync(new URL(ruta, raiz), 'utf8').matchAll(
          /new Logger\((?:'(\w+)'|(\w+)\.name)\)/g,
        ),
      ])
      .map((hallado) => hallado[1] ?? hallado[2])
      .filter((contexto) => contexto !== 'HTTP' && !etiquetaDe(contexto));
    expect(sinEtiqueta).toEqual([]);
  });
});
