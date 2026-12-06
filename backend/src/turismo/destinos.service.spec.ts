import { jest } from '@jest/globals';
import { ConflictException, NotFoundException } from '@nestjs/common';
import type { OtpService } from '../operaciones/otp/otp.service.js';
import type { CiudadWikidata } from './adaptador/wikidata.js';
import type { DestinosRepository } from './destinos.repository.js';
import { DestinosService } from './destinos.service.js';
import type { AeropuertoCiudad, LlegadaDirecta } from './dominio/destino.js';
import type { EventoGdacs } from './dominio/eventos.js';
import type { FuentesTurismo } from './fuentes-turismo.js';

const aeropuerto = (
  iata: string,
  extra: Partial<AeropuertoCiudad> = {},
): AeropuertoCiudad => ({
  coincidencias: 1,
  id: iata.toLowerCase(),
  iata,
  nombre: `Aeropuerto ${iata}`,
  ciudad: 'Buenos Aires',
  latitud: -34.7,
  longitud: -58.4,
  pais: 'Argentina',
  codigoIsoPais: 'AR',
  pedido: iata === 'EZE',
  ...extra,
});
const wikidata: CiudadWikidata = {
  id: 'Q1486',
  nombre: 'Buenos Aires',
  iatas: ['AEP', 'EZE'],
  coordenadas: { lat: -34.6, lon: -58.38 },
  archivoPortada: 'BA.jpg',
  articulos: { es: 'Buenos Aires', en: 'Buenos Aires' },
  iso3: 'ARG',
  datos: {
    monedas: [],
    idiomas: ['español'],
    husos: ['UTC−3'],
    enchufes: [],
    prefijo: '+54',
  },
};
const llegada = (origenIata: string): LlegadaDirecta => ({
  origenId: origenIata.toLowerCase(),
  origenIata,
  origenNombre: origenIata,
  origenCiudad: null,
  origenPais: 'X',
  destinoId: 'eze',
  destinoIata: 'EZE',
  aerolineas: 2,
});
const inundacion: EventoGdacs = {
  id: 'FL-1',
  tipo: 'FL',
  nivel: 'naranja',
  nombre: 'Flood',
  lat: -34,
  lon: -58,
  desde: new Date().toISOString(),
  hasta: new Date().toISOString(),
  severidad: null,
  paisesAfectados: ['AR'],
  url: null,
};

function crear(aeropuertos = [aeropuerto('EZE'), aeropuerto('AEP')]) {
  const repository = {
    aeropuertosDeCiudad: jest.fn(() => Promise.resolve(aeropuertos)),
    llegadasDirectas: jest.fn(() =>
      Promise.resolve([llegada('MIA'), llegada('GRU')]),
    ),
    distanciasKm: jest.fn(() => Promise.resolve(new Map([['FL-1', 50]]))),
    ciudades: jest.fn(() => Promise.resolve([])),
  };
  const fuentes = {
    ciudadWikidata: jest.fn(() =>
      Promise.resolve<CiudadWikidata | null>(wikidata),
    ),
    guia: jest.fn(() => Promise.resolve(null)),
    portada: jest.fn(() => Promise.resolve(null)),
    eventos: jest.fn(() => Promise.resolve([inundacion])),
  };
  const otp = {
    leerPuntualidad: jest.fn(() =>
      Promise.resolve({
        periodo: '2026-11',
        de: (par: { origenId: string }) => ({
          resultado:
            par.origenId === 'gru'
              ? { otp15: 90, nivel: 'ALTA' }
              : { otp15: null, nivel: 'SIN_DATOS' },
        }),
      }),
    ),
  };
  const servicio = new DestinosService(
    repository as unknown as DestinosRepository,
    fuentes as unknown as FuentesTurismo,
    otp as unknown as OtpService,
  );
  return { servicio, repository, fuentes };
}

describe('DestinosService', () => {
  beforeEach(() =>
    jest.spyOn(console, 'warn').mockImplementation(() => undefined),
  );
  afterEach(() => jest.restoreAllMocks());

  it('agrupa la ciudad y combina datos, eventos cercanos y llegadas con el par destacado', async () => {
    const { servicio, fuentes, repository } = crear();
    const ficha = await servicio.consultar('eze', 'mia');
    expect(ficha.ciudad).toMatchObject({
      iata: 'EZE',
      nombre: 'Buenos Aires',
      centro: { lat: -34.6, lon: -58.38 },
    });
    expect(ficha.ciudad.aeropuertos.map((a) => a.iata)).toEqual(['EZE', 'AEP']);
    expect(fuentes.ciudadWikidata).toHaveBeenCalledWith(
      ['EZE', 'AEP'],
      'Buenos Aires',
    );
    expect(fuentes.guia).toHaveBeenCalledWith(
      expect.objectContaining({
        paisEn: 'Argentina',
        articulos: wikidata.articulos,
      }),
    );
    expect(fuentes.eventos).toHaveBeenCalledWith('ARG', expect.any(Date));
    expect(repository.distanciasKm).toHaveBeenCalledWith(
      { lat: -34.6, lon: -58.38 },
      [inundacion],
    );
    expect(ficha.eventos?.eventos).toEqual([
      { ...inundacion, distanciaKm: 50 },
    ]);
    expect(ficha.datosPracticos).toMatchObject({
      fuente: 'Wikidata',
      prefijo: '+54',
    });
    expect(ficha.llegadas).toMatchObject({ periodo: '2026-11', origen: 'MIA' });
    expect(
      ficha.llegadas?.llegadas.map((l) => [l.origenIata, l.destacada]),
    ).toEqual([
      ['MIA', true],
      ['GRU', false],
    ]);
    expect(ficha.errores).toEqual([]);
  });

  it('una fuente caída deja su bloque en null y se informa en errores', async () => {
    const { servicio, fuentes } = crear();
    fuentes.ciudadWikidata.mockRejectedValue(new Error('SPARQL 502'));
    fuentes.eventos.mockRejectedValue(new Error('GDACS caído'));
    const ficha = await servicio.consultar('EZE');
    expect(ficha.errores).toEqual(['datos', 'eventos']);
    expect(ficha.datosPracticos).toBeNull();
    expect(ficha.eventos).toBeNull();
    // Sin Wikidata la guía se busca por título y el centro sale de los aeropuertos.
    expect(fuentes.guia).toHaveBeenCalledWith(
      expect.not.objectContaining({ articulos: expect.anything() }),
    );
    expect(fuentes.portada).not.toHaveBeenCalled();
    expect(ficha.ciudad.centro).toEqual({ lat: -34.7, lon: -58.4 });
    expect(ficha.llegadas?.llegadas).toHaveLength(2);
  });

  it('responde 404 si no existe y 409 si el código es ambiguo', async () => {
    await expect(crear([]).servicio.consultar('XXX')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(
      crear([aeropuerto('EZE', { coincidencias: 2 })]).servicio.consultar(
        'EZE',
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('busca con el texto recortado y destaca con su propio límite', async () => {
    const { servicio, repository } = crear();
    await servicio.buscar('  buenos ');
    await servicio.destacados();
    expect(repository.ciudades.mock.calls).toEqual([
      [{ texto: 'buenos', limite: 10 }],
      [{ texto: '', limite: 12 }],
    ]);
  });
});
