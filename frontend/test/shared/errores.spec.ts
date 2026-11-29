import { describe, expect, it } from 'vitest';
import { mensajeError } from '../../app/shared/utils/errores';
import { ErrorSolicitud } from '../../app/shared/utils/erroresCampo';

describe('mensajeError', () => {
  it('prefiere el mensaje del backend', () => {
    expect(mensajeError({ statusCode: 409, data: { message: 'Ya existe.' } }, 'Falló')).toBe('Ya existe.');
  });

  it('muestra los errores propios de la app', () => {
    expect(mensajeError(new ErrorSolicitud('Revisá los datos.'), 'Falló')).toBe('Revisá los datos.');
    expect(mensajeError(new Error('Tu sesión venció.'), 'Falló')).toBe('Tu sesión venció.');
  });

  it('nunca muestra el texto crudo de $fetch', () => {
    const deFetch = Object.assign(new Error('[GET] "/api/x": 500 Internal Server Error'), { statusCode: 500 });
    const conCuerpo = Object.assign(new Error('[GET] "/api/x": 500'), { data: {} });
    const sinRespuesta = Object.assign(new Error('[GET] "/api/x": <no response> Failed to fetch'), { name: 'FetchError' });
    for (const causa of [deFetch, conCuerpo, sinRespuesta, 'texto', null]) expect(mensajeError(causa, 'Falló')).toBe('Falló');
  });
});
