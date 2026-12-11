import { jest } from '@jest/globals';
import { LecturasCacheService } from '../infraestructura/cache/lecturas-cache.service.js';
import type { RedisService } from '../infraestructura/redis/redis.service.js';
import { ErrorFuente, type PedirJson } from './adaptador/pedir-json.js';
import { FuentesTurismo, TTL } from './fuentes-turismo.js';

/** Redis en memoria: guarda valor y TTL de cada clave. */
function redisEnMemoria() {
  const datos = new Map<string, { valor: string; ttl: number }>();
  const cliente = {
    get: (clave: string) => Promise.resolve(datos.get(clave)?.valor ?? null),
    mget: (claves: string[]) => Promise.resolve(claves.map(() => null)),
    set: (clave: string, valor: string, _ex: string, ttl: number) => {
      datos.set(clave, { valor, ttl });
      return Promise.resolve('OK');
    },
  };
  return {
    datos,
    redis: { getClient: () => cliente } as unknown as RedisService,
  };
}

function crear(pedir: PedirJson) {
  const { datos, redis } = redisEnMemoria();
  const espia = jest.fn(pedir);
  const fuentes = new FuentesTurismo(espia, new LecturasCacheService(redis));
  const ttls = (recurso: string) =>
    [...datos].filter(([k]) => k.includes(recurso)).map(([, v]) => v.ttl);
  return { fuentes, pedir: espia, ttls };
}

const lugar = {
  ciudad: 'Córdoba',
  paisEs: 'Argentina',
  paisEn: 'Argentina',
  articulos: { es: 'Córdoba (Argentina)', en: null },
};

describe('FuentesTurismo', () => {
  beforeEach(() =>
    jest.spyOn(console, 'warn').mockImplementation(() => undefined),
  );
  afterEach(() => jest.restoreAllMocks());

  it('una guía encontrada se guarda 7 días y la segunda lectura no sale a la red', async () => {
    const { fuentes, pedir, ttls } = crear(() =>
      Promise.resolve({
        parse: {
          title: 'Córdoba (Argentina)',
          wikitext: '== Ver ==\n* {{ver|nombre=Cabildo}}',
        },
      }),
    );
    expect((await fuentes.guia(lugar))?.secciones[0].listados).toHaveLength(1);
    expect(await fuentes.guia(lugar)).not.toBeNull();
    expect(pedir).toHaveBeenCalledTimes(1);
    expect(ttls('turismo-guia-v4')).toEqual([TTL.guia]);
  });

  it('«sin guía» confirmado por la fuente se guarda un día', async () => {
    const { fuentes, ttls } = crear(() =>
      Promise.resolve({ error: { code: 'missingtitle' } }),
    );
    expect(await fuentes.guia(lugar)).toBeNull();
    expect(ttls('turismo-guia-v4')).toEqual([TTL.ausente]);
  });

  it('un 429 no se guarda como «sin guía»: se recuerda el fallo lo que pidió la fuente', async () => {
    const { fuentes, pedir, ttls } = crear(() =>
      Promise.reject(new ErrorFuente('HTTP 429', true, 90)),
    );
    await expect(fuentes.guia(lugar)).rejects.toBeInstanceOf(ErrorFuente);
    await expect(fuentes.guia(lugar)).rejects.toThrow('HTTP 429');
    // El fallo guardado evita volver a pedir en ráfaga.
    expect(pedir).toHaveBeenCalledTimes(1);
    expect(ttls('turismo-guia-v4')).toEqual([90]);
  });

  it('el tiempo de un fallo se acota entre 1 y 15 minutos', async () => {
    const corto = crear(() => Promise.reject(new ErrorFuente('x', true, 1)));
    await expect(corto.fuentes.portada('a.jpg')).rejects.toThrow();
    expect(corto.ttls('turismo-portada')).toEqual([TTL.falloMinimo]);
    const largo = crear(() => Promise.reject(new Error('inesperado')));
    await expect(largo.fuentes.portada('a.jpg')).rejects.toThrow('inesperado');
    expect(largo.ttls('turismo-portada')).toEqual([300]);
  });

  it('eventos: une la consulta global y la del país, guardadas una hora', async () => {
    const feature = (eventid: number) => ({
      geometry: { coordinates: [-58, -34] },
      properties: {
        eventtype: 'FL',
        eventid,
        alertlevel: 'Orange',
        fromdate: '2026-12-01T00:00:00',
      },
    });
    const { fuentes, pedir, ttls } = crear((url) =>
      Promise.resolve({
        features: url.includes('country=ARG')
          ? [feature(1), feature(2)]
          : [feature(1)],
      }),
    );
    const eventos = await fuentes.eventos(
      'ARG',
      new Date('2026-12-06T12:00:00Z'),
    );
    expect(eventos.map((e) => e.id)).toEqual(['FL-1', 'FL-2']);
    expect(pedir).toHaveBeenCalledTimes(2);
    expect(ttls('turismo-gdacs')).toEqual([TTL.eventos, TTL.eventos]);
  });

  it('sin caché consulta directo a la fuente', async () => {
    const pedir = jest.fn<PedirJson>(() => Promise.resolve(null));
    const fuentes = new FuentesTurismo(pedir);
    expect(await fuentes.eventos(null)).toEqual([]);
    expect(pedir).toHaveBeenCalledTimes(1);
  });

  it('el pronóstico se guarda una hora y los promedios mensuales 30 días, por coordenada redondeada', async () => {
    const { fuentes, pedir, ttls } = crear((url) =>
      Promise.resolve(
        url.includes('archive')
          ? {
              daily: {
                time: ['2025-01-01'],
                temperature_2m_max: [30],
                temperature_2m_min: [20],
                precipitation_sum: [5],
              },
            }
          : { daily: { time: [] } },
      ),
    );
    const ahora = new Date('2026-12-09T12:00:00Z');
    await fuentes.pronostico({ lat: -34.6037, lon: -58.3816 });
    await fuentes.pronostico({ lat: -34.6011, lon: -58.3799 });
    expect(
      await fuentes.climaMensual({ lat: -34.6, lon: -58.38 }, ahora),
    ).toEqual([{ mes: 1, maxima: 30, minima: 20, lluvia: 5 }]);
    // Las dos primeras coordenadas redondean al mismo punto: un solo pedido de pronóstico.
    expect(pedir).toHaveBeenCalledTimes(2);
    expect(ttls('turismo-pronostico')).toEqual([TTL.pronostico]);
    expect(ttls('turismo-clima-mensual')).toEqual([TTL.climaMensual]);
  });
});
