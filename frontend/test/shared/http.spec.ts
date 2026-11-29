import { describe, expect, it, vi } from 'vitest';
import { consulta, datosError, estadoHttp, guardar, mensajeBackend, type BackendRequest } from '../../app/shared/services/http';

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

describe('consulta de un listado', () => {
  it('omite los filtros vacíos y los que significan "todos"', () => {
    expect(consulta({ busqueda: '', estado: 'todos', fuente: 'todas', rol: 'all', origenId: null, mes: undefined }))
      .toEqual({ busqueda: undefined, estado: undefined, fuente: undefined, rol: undefined, origenId: undefined, mes: undefined });
  });

  it('conserva los valores que filtran, incluidos 0 y false', () => {
    expect(consulta({ periodo: '2026-01', pagina: 0, activo: false, limite: 20 }))
      .toEqual({ periodo: '2026-01', pagina: 0, activo: false, limite: 20 });
  });
});

describe('guardar un recurso', () => {
  it('crea con POST sin id y actualiza con PATCH con id', async () => {
    const request = vi.fn(async () => ({})) as unknown as BackendRequest;
    await guardar(request, '/recursos', undefined, { nombre: 'A' });
    await guardar(request, '/recursos', 'r1', { nombre: 'B' });
    expect(request).toHaveBeenNthCalledWith(1, '/recursos', { method: 'POST', body: { nombre: 'A' } });
    expect(request).toHaveBeenNthCalledWith(2, '/recursos/r1', { method: 'PATCH', body: { nombre: 'B' } });
  });
});
