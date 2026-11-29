import { describe, expect, it } from 'vitest';
import { datosError, estadoHttp, mensajeBackend } from '../../app/shared/services/http';

describe('errores HTTP del backend', () => {
  it('lee el código HTTP solo si es numérico', () => {
    expect(estadoHttp({ statusCode: 409 })).toBe(409);
    expect(estadoHttp({ statusCode: '409' })).toBeUndefined();
    expect(estadoHttp(null)).toBeUndefined();
    expect(estadoHttp(new Error('red'))).toBeUndefined();
  });

  it('lee el cuerpo de error solo si es un objeto', () => {
    expect(datosError({ data: { ejecucionId: 'job-1' } })).toEqual({ ejecucionId: 'job-1' });
    expect(datosError({ data: 'texto' })).toBeUndefined();
    expect(datosError(undefined)).toBeUndefined();
  });

  it('devuelve el mensaje del backend y une los de validación', () => {
    expect(mensajeBackend({ data: { message: 'Período sin datos.' } })).toBe('Período sin datos.');
    expect(mensajeBackend({ data: { message: ['Falta el nombre.', 'IATA inválido.'] } })).toBe('Falta el nombre. IATA inválido.');
  });

  it('no inventa mensajes cuando el backend no envía uno utilizable', () => {
    for (const causa of [new Error('[GET] "/api/x": 500'), { data: { message: '' } }, { data: { message: [] } }, { data: { message: 3 } }, null])
      expect(mensajeBackend(causa)).toBeUndefined();
  });
});
