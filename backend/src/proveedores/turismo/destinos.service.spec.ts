import { ConflictException, NotFoundException } from '@nestjs/common';
import { jest } from '@jest/globals';
import type { RedisService } from '../../infraestructura/redis/redis.service.js';
import { URL_AVISOS_CANADA } from './adaptador/avisos-canada.js';
import type {
  AeropuertoDestino,
  DestinosRepository,
} from './destinos.repository.js';
import { DestinosService } from './destinos.service.js';

const madrid: AeropuertoDestino = {
  id: 'mad',
  iata: 'MAD',
  nombre: 'Adolfo Suárez Madrid-Barajas',
  ciudad: 'Madrid',
  pais: { nombre: 'España', codigoIso: 'ES' },
};
const AVISOS = {
  data: {
    ES: {
      'country-iso': 'ES',
      'country-eng': 'Spain',
      'advisory-state': 1,
      eng: { 'url-slug': 'spain' },
    },
  },
};
const WIKI = {
  parse: { title: 'Madrid', wikitext: '== Ver ==\n* {{ver|nombre=Prado}}' },
};

function crear(aeropuertos: AeropuertoDestino[] = [madrid]) {
  const memoria = new Map<string, string>();
  const redis = {
    get: jest.fn((clave: string) =>
      Promise.resolve(memoria.get(clave) ?? null),
    ),
    set: jest.fn((clave: string, valor: string) => {
      memoria.set(clave, valor);
      return Promise.resolve();
    }),
  };
  const repository = { porIata: jest.fn(() => Promise.resolve(aeropuertos)) };
  const servicio = new DestinosService(
    repository as unknown as DestinosRepository,
    redis as unknown as RedisService,
  );
  const pedir = jest.fn((url: string) =>
    Promise.resolve(url === URL_AVISOS_CANADA ? AVISOS : WIKI),
  );
  servicio.pedir = pedir;
  return { servicio, redis, pedir, repository };
}

describe('DestinosService', () => {
  it('combina guía y aviso del país, y la segunda consulta sale de la caché', async () => {
    const { servicio, pedir, redis } = crear();
    const primera = await servicio.consultar('mad');
    expect(primera).toMatchObject({
      aeropuerto: { iata: 'MAD', ciudad: 'Madrid', pais: 'España' },
      guia: { titulo: 'Madrid', ver: [{ nombre: 'Prado' }] },
      aviso: { nivel: 1, resumen: 'Extremar las precauciones' },
      errores: [],
    });
    expect(redis.set).toHaveBeenCalledWith(
      expect.stringContaining('turismo:guia'),
      expect.any(String),
      7 * 24 * 3600,
    );
    const llamadas = pedir.mock.calls.length;
    expect(await servicio.consultar('MAD')).toEqual(primera);
    expect(pedir).toHaveBeenCalledTimes(llamadas);
  });

  it('una fuente caída se informa en errores sin ocultar la otra', async () => {
    const { servicio, pedir } = crear();
    pedir.mockImplementation((url: string) =>
      url === URL_AVISOS_CANADA
        ? Promise.reject(new Error('caída'))
        : Promise.resolve(WIKI),
    );
    const respuesta = await servicio.consultar('MAD');
    expect(respuesta.errores).toEqual(['aviso']);
    expect(respuesta.aviso).toBeNull();
    expect(respuesta.guia?.ver).toHaveLength(1);
  });

  it('sin Redis consulta directo a las fuentes', async () => {
    const { servicio, redis } = crear();
    redis.get.mockRejectedValue(new Error('sin redis'));
    redis.set.mockRejectedValue(new Error('sin redis'));
    expect((await servicio.consultar('MAD')).errores).toEqual([]);
  });

  it('responde 404 si no existe y 409 si el código es ambiguo', async () => {
    await expect(crear([]).servicio.consultar('XXX')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(
      crear([madrid, madrid]).servicio.consultar('MAD'),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
