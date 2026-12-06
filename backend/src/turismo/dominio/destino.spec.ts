import {
  centroCiudad,
  ordenarLlegadas,
  resolverCiudad,
  type AeropuertoCiudad,
  type LlegadaConPuntualidad,
} from './destino.js';

const aeropuerto = (
  extra: Partial<AeropuertoCiudad> = {},
): AeropuertoCiudad => ({
  coincidencias: 1,
  id: 'eze',
  iata: 'EZE',
  nombre: 'Ezeiza',
  ciudad: 'Buenos Aires',
  latitud: -34.8,
  longitud: -58.5,
  pais: 'Argentina',
  codigoIsoPais: 'AR',
  pedido: true,
  ...extra,
});

describe('resolverCiudad', () => {
  it('distingue inexistente, ambigua y encontrada', () => {
    expect(resolverCiudad([])).toEqual({ tipo: 'inexistente' });
    expect(resolverCiudad([aeropuerto({ coincidencias: 2 })])).toEqual({
      tipo: 'ambigua',
    });
    expect(resolverCiudad([aeropuerto()]).tipo).toBe('encontrada');
  });
});

describe('centroCiudad', () => {
  it('usa Wikidata si lo hay y si no promedia los aeropuertos', () => {
    const aeropuertos = [
      aeropuerto(),
      aeropuerto({ iata: 'AEP', latitud: -34.6, longitud: -58.3 }),
    ];
    expect(centroCiudad(aeropuertos, { lat: 1, lon: 2 })).toEqual({
      lat: 1,
      lon: 2,
    });
    const centro = centroCiudad(aeropuertos, null);
    expect(centro.lat).toBeCloseTo(-34.7);
    expect(centro.lon).toBeCloseTo(-58.4);
  });
});

describe('ordenarLlegadas', () => {
  const llegada = (
    origenIata: string,
    otp15: number | null,
    destacada = false,
  ): LlegadaConPuntualidad => ({
    origenId: origenIata,
    origenIata,
    origenNombre: origenIata,
    origenCiudad: null,
    origenPais: 'X',
    destinoId: 'eze',
    destinoIata: 'EZE',
    aerolineas: 1,
    otp15,
    nivel: otp15 === null ? 'SIN_DATOS' : otp15 > 85 ? 'ALTA' : 'MEDIA',
    destacada,
  });

  it('primero el par buscado, luego por OTP-15 y al final las sin medir', () => {
    expect(
      ordenarLlegadas([
        llegada('SCL', null),
        llegada('MIA', 70),
        llegada('GRU', 90),
        llegada('MAD', null, true),
      ]).map((l) => l.origenIata),
    ).toEqual(['MAD', 'GRU', 'MIA', 'SCL']);
  });
});
