import { avisarCambio } from './cambios-publicados.js';
import { LecturasCacheService } from './lecturas-cache.service.js';
import type { RedisService } from '../redis/redis.service.js';

/** Redis en memoria con los cuatro comandos que usa la caché. */
class RedisFalso {
  datos = new Map<string, string>();
  ttl = new Map<string, number>();
  caido = false;
  incrCaido = false;

  private revisar() {
    if (this.caido) return Promise.reject(new Error('conexión rechazada'));
    return undefined;
  }
  vence = new Map<string, number>();
  get = (clave: string) =>
    this.revisar() ??
    Promise.resolve().then(() => {
      // Como Redis: lo vencido ya no se lee.
      if ((this.vence.get(clave) ?? Infinity) <= Date.now()) return null;
      return this.datos.get(clave) ?? null;
    });
  mget = (claves: string[]) =>
    this.revisar() ??
    Promise.resolve(claves.map((c) => this.datos.get(c) ?? null));
  set = (clave: string, valor: string, _ex: string, segundos: number) =>
    this.revisar() ??
    Promise.resolve().then(() => {
      this.datos.set(clave, valor);
      this.ttl.set(clave, segundos);
      this.vence.set(clave, Date.now() + segundos * 1000);
      return 'OK';
    });
  incr = (clave: string) =>
    (this.incrCaido
      ? Promise.reject(new Error('OOM command not allowed'))
      : undefined) ??
    this.revisar() ??
    Promise.resolve().then(() => {
      const siguiente = Number(this.datos.get(clave) ?? 0) + 1;
      this.datos.set(clave, String(siguiente));
      return siguiente;
    });
}

const opciones = (parametros: unknown = { limit: 50 }) => ({
  dominios: ['metricas' as const, 'catalogo' as const],
  recurso: 'prueba',
  parametros,
  ttlSegundos: 120,
});

const claves = (redis: RedisFalso) =>
  [...redis.datos.keys()].filter((k) => k.includes('prueba'));

describe('LecturasCacheService', () => {
  let redis: RedisFalso;
  let cache: LecturasCacheService;

  beforeEach(() => {
    redis = new RedisFalso();
    cache = new LecturasCacheService({
      getClient: () => redis,
    } as unknown as RedisService);
    cache.onModuleInit();
  });
  afterEach(() => {
    cache.onModuleDestroy();
    jest.restoreAllMocks();
  });

  it('sirve la segunda lectura desde la caché y guarda con TTL', async () => {
    const cargar = jest.fn(() => Promise.resolve({ n: 1 }));
    expect(await cache.leer(opciones(), cargar)).toEqual({ n: 1 });
    expect(await cache.leer(opciones(), cargar)).toEqual({ n: 1 });
    expect(cargar).toHaveBeenCalledTimes(1);
    expect([...redis.ttl.values()]).toEqual([120]);
    expect(cache.estadisticas()).toMatchObject({ aciertos: 1, fallos: 1 });
  });

  it('avisa a los oyentes de invalidación con la generación nueva, tras el INCR', async () => {
    const avisos: Array<[string, number]> = [];
    const baja = cache.alInvalidar((dominio, generacion) => {
      avisos.push([dominio, generacion]);
      return Promise.resolve();
    });
    await avisarCambio('metricas');
    await avisarCambio('metricas');
    expect(avisos).toEqual([
      ['metricas', 1],
      ['metricas', 2],
    ]);
    expect(await cache.generacion('metricas')).toBe(2);
    baja();
    await avisarCambio('metricas');
    expect(avisos).toHaveLength(2);
  });

  it('un oyente de invalidación que falla no impide invalidar', async () => {
    cache.alInvalidar(() => Promise.reject(new Error('cola caída')));
    const cargar = jest.fn(() => Promise.resolve('x'));
    await cache.leer(opciones(), cargar);
    await avisarCambio('metricas');
    await cache.leer(opciones(), cargar);
    expect(cargar).toHaveBeenCalledTimes(2);
  });

  it('normaliza parámetros: el orden de claves no cambia la entrada', async () => {
    const cargar = jest.fn(() => Promise.resolve('x'));
    await cache.leer(opciones({ a: 1, b: 2, c: undefined }), cargar);
    await cache.leer(opciones({ b: 2, a: 1 }), cargar);
    expect(cargar).toHaveBeenCalledTimes(1);
    await cache.leer(opciones({ a: 1, b: 3 }), cargar);
    expect(cargar).toHaveBeenCalledTimes(2);
  });

  it('una promoción confirmada invalida lo guardado', async () => {
    let version = 'vieja';
    const cargar = () => Promise.resolve(version);
    expect(await cache.leer(opciones(), cargar)).toBe('vieja');
    version = 'nueva';
    expect(await cache.leer(opciones(), cargar)).toBe('vieja');
    await avisarCambio('metricas');
    expect(await cache.leer(opciones(), cargar)).toBe('nueva');
  });

  it('un lector atrasado no deja la revisión anterior como vigente', async () => {
    let revision = 'v1';
    let liberar!: () => void;
    const pausa = new Promise<void>((resolver) => (liberar = resolver));
    // El lector empieza con la revisión v1 y se demora antes de terminar su consulta.
    let empezo!: () => void;
    const empezada = new Promise<void>((resolver) => (empezo = resolver));
    const atrasado = cache.leer(opciones(), async () => {
      const leido = revision;
      empezo();
      await pausa;
      return leido;
    });
    await empezada;
    // Mientras tanto se promueve v2 y se avisa tras el commit.
    revision = 'v2';
    await avisarCambio('metricas');
    liberar();
    expect(await atrasado).toBe('v1');
    // El lector atrasado no guardó nada: no pisa una entrada ya renovada.
    expect(claves(redis)).toEqual([]);
    // Lo que dejó el lector atrasado no se sirve: la siguiente lectura ve v2.
    expect(await cache.leer(opciones(), () => Promise.resolve(revision))).toBe(
      'v2',
    );
  });

  it('si Redis falla lee de la base, sin propagar el error', async () => {
    redis.caido = true;
    const cargar = jest.fn(() => Promise.resolve('base'));
    expect(await cache.leer(opciones(), cargar)).toBe('base');
    // Pausa tras el fallo: no vuelve a pagar el límite de Redis en cada lectura.
    expect(await cache.leer(opciones(), cargar)).toBe('base');
    expect(cargar).toHaveBeenCalledTimes(2);
    expect(cache.estadisticas()).toMatchObject({ errores: 1, omitidas: 1 });
  });

  it('un error de la base se propaga y no se guarda', async () => {
    await expect(
      cache.leer(opciones(), () => Promise.reject(new Error('base caída'))),
    ).rejects.toThrow('base caída');
    expect([...redis.datos.keys()].filter((k) => k.includes('prueba'))).toEqual(
      [],
    );
  });

  it('no guarda entradas que superan el tope de tamaño', async () => {
    const grande = 'x'.repeat(300 * 1024);
    await cache.leer(opciones(), () => Promise.resolve(grande));
    expect([...redis.datos.keys()].filter((k) => k.includes('prueba'))).toEqual(
      [],
    );
  });

  it('lectores simultáneos de una clave comparten una sola consulta', async () => {
    const cargar = jest.fn(
      () => new Promise<string>((r) => setTimeout(() => r('uno'), 20)),
    );
    const resultados = await Promise.all([
      cache.leer(opciones(), cargar),
      cache.leer(opciones(), cargar),
      cache.leer(opciones(), cargar),
    ]);
    expect(resultados).toEqual(['uno', 'uno', 'uno']);
    expect(cargar).toHaveBeenCalledTimes(1);
  });

  it('avisar sin Redis disponible no rompe al escritor', async () => {
    redis.caido = true;
    await expect(avisarCambio('catalogo')).resolves.toBeUndefined();
  });

  it('muchas invalidaciones seguidas no acumulan claves guardadas', async () => {
    for (let i = 0; i < 25; i++) {
      await cache.leer(opciones(), () => Promise.resolve(i));
      await avisarCambio('metricas');
    }
    expect(claves(redis)).toHaveLength(1);
  });

  it('un INCR perdido pausa la caché hasta el TTL para no servir lo anterior al cambio', async () => {
    let version = 'vieja';
    const cargar = () => Promise.resolve(version);
    expect(await cache.leer(opciones(), cargar)).toBe('vieja');
    version = 'nueva';
    redis.incrCaido = true; // p. ej. Redis lleno con noeviction rechaza escrituras
    await avisarCambio('metricas');
    redis.incrCaido = false;
    const ahora = Date.now();
    const reloj = jest.spyOn(Date, 'now');
    reloj.mockReturnValue(ahora + 30_000); // pasó la pausa corta, no el TTL
    expect(await cache.leer(opciones(), cargar)).toBe('nueva');
    reloj.mockReturnValue(ahora + 121_000); // ya expiró lo guardado antes del cambio
    expect(await cache.leer(opciones(), cargar)).toBe('nueva');
    reloj.mockRestore();
  });

  describe('sin dominios (datos externos)', () => {
    const externa = (ttlSegundos: number | ((v: string) => number)) => ({
      dominios: [],
      recurso: 'prueba-externa',
      parametros: { iata: 'EZE' },
      ttlSegundos,
    });

    it('guarda solo con TTL y no consulta generaciones', async () => {
      const mget = jest.spyOn(redis, 'mget');
      const cargar = jest.fn(() => Promise.resolve('guía'));
      expect(await cache.leer(externa(3600), cargar)).toBe('guía');
      expect(await cache.leer(externa(3600), cargar)).toBe('guía');
      expect(cargar).toHaveBeenCalledTimes(1);
      expect(mget).not.toHaveBeenCalled();
      expect([...redis.ttl.values()]).toEqual([3600]);
    });

    it('el TTL puede depender del valor y cero no guarda', async () => {
      const ttl = (v: string) => (v === 'fallo' ? 60 : v === 'nada' ? 0 : 900);
      await cache.leer(externa(ttl), () => Promise.resolve('fallo'));
      expect([...redis.ttl.values()]).toEqual([60]);
      redis.datos.clear();
      redis.ttl.clear();
      await cache.leer(externa(ttl), () => Promise.resolve('nada'));
      expect(redis.ttl.size).toBe(0);
    });

    it('un TTL largo sin dominios no alarga la pausa tras un INCR perdido', async () => {
      await cache.leer(externa(7 * 24 * 3600), () => Promise.resolve('x'));
      expect(await cache.leer(opciones(), () => Promise.resolve('a'))).toBe(
        'a',
      );
      redis.incrCaido = true;
      await avisarCambio('metricas');
      redis.incrCaido = false;
      const reloj = jest.spyOn(Date, 'now');
      reloj.mockReturnValue(Date.now() + 121_000);
      const cargar = jest.fn(() => Promise.resolve('b'));
      expect(await cache.leer(opciones(), cargar)).toBe('b');
      expect(cache.estadisticas().omitidas).toBe(0);
      reloj.mockRestore();
    });
  });
});
