import { describe, expect, it } from 'vitest';
import { formatearCoordenadas, formatearFecha, formatearTamano, partesCoordenadas } from '~/shared/utils/formato';

describe('coordenadas', () => {
  it('formatea [lon, lat] con hemisferio y los decimales pedidos', () => {
    expect(formatearCoordenadas([-58.5358, -34.8222])).toBe('34.82°S, 58.54°W');
    expect(formatearCoordenadas([2.5479, 49.0097], 4)).toBe('49.0097°N, 2.5479°E');
  });

  it('separa latitud y longitud y usa «--» sin coordenadas', () => {
    expect(partesCoordenadas([-58.5358, -34.8222])).toEqual({ latitud: '34.82°S', longitud: '58.54°W' });
    expect(formatearCoordenadas(undefined)).toBe('--');
  });
});

describe('formatearFecha', () => {
  it('formatea en hora de Argentina y protege fechas faltantes o inválidas', () => {
    expect(formatearFecha('2026-10-01T12:00:00Z')).toMatch(/1 oct 2026/);
    expect(formatearFecha(null)).toBe('—');
    expect(formatearFecha('no es una fecha')).toBe('—');
  });
});

describe('formatearTamano', () => {
  it('elige la unidad binaria y usa coma decimal', () => {
    expect(formatearTamano(0)).toBe('0\u00a0B');
    expect(formatearTamano(512)).toBe('512\u00a0B');
    expect(formatearTamano(1536)).toBe('1,5\u00a0KB');
    expect(formatearTamano(3 * 1024 ** 3)).toBe('3\u00a0GB');
  });
});
