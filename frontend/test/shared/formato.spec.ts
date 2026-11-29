import { describe, expect, it } from 'vitest';
import { formatearCoordenadas, partesCoordenadas } from '~/shared/utils/formato';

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
