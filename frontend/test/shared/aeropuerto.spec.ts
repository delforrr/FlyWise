import { describe, expect, it } from 'vitest';
import { etiquetaAeropuerto, mapAeropuerto } from '~/shared/utils/aeropuerto';
import { extremoFixture } from '../fixtures/lecturaMapa';

const catalogo = {
  id: 'a', nombre: 'Sin códigos', ciudad: null, nombrePais: 'Argentina', codigoIsoPais: 'AR',
  iata: null, icao: null, latitud: -34, longitud: -58, cantidadRutas: 3,
};

describe('Aeropuerto de la API', () => {
  it('etiqueta con IATA, luego ICAO y por último el nombre', () => {
    expect(etiquetaAeropuerto({ iata: 'EZE', icao: 'SAEZ', nombre: 'Ezeiza' })).toBe('EZE');
    expect(etiquetaAeropuerto({ iata: null, icao: 'SAEZ', nombre: 'Ezeiza' })).toBe('SAEZ');
    expect(etiquetaAeropuerto({ iata: null, icao: null, nombre: 'Ezeiza' })).toBe('Ezeiza');
  });

  it('adapta igual el catálogo y el extremo de ruta, cada uno con sus campos', () => {
    const extremo = extremoFixture('a', null, { nombre: 'Sin códigos', codigoIsoPais: 'AR', coordenadas: [-58, -34] });
    const comun = { id: 'a', iata: 'Sin códigos', codigoIata: null, ciudad: 'Sin códigos', pais: 'Argentina', codigoIsoPais: 'AR', coordenadas: [-58, -34] };
    expect(mapAeropuerto(catalogo)).toEqual({ ...comun, nombre: 'Sin códigos', icao: undefined, cantidadConexiones: 3 });
    expect(mapAeropuerto(extremo)).toEqual({ ...comun, nombre: 'Sin códigos', icao: undefined });
  });
});
