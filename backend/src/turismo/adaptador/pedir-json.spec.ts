import { jest } from '@jest/globals';
import { crearPedirJson, ErrorFuente, segundosDeEspera } from './pedir-json.js';

function respuesta(
  estado: number,
  cuerpo = '',
  cabeceras: Record<string, string> = {},
) {
  return new Response(estado === 204 ? null : cuerpo, {
    status: estado,
    headers: cabeceras,
  });
}

function cliente(...respuestas: (Response | Error)[]) {
  let reloj = 1_000_000;
  const fetch = jest.fn<typeof globalThis.fetch>(() => {
    const siguiente = respuestas.shift()!;
    return siguiente instanceof Error
      ? Promise.reject(siguiente)
      : Promise.resolve(siguiente);
  });
  const pedir = crearPedirJson({
    fetch,
    ahora: () => reloj,
  });
  return { pedir, fetch, avanzar: (ms: number) => (reloj += ms) };
}

const URL_WIKI = 'https://es.wikivoyage.org/w/api.php?action=parse';

describe('crearPedirJson', () => {
  it('identifica al cliente y devuelve el JSON', async () => {
    const { pedir, fetch } = cliente(respuesta(200, '{"ok":1}'));
    expect(await pedir(URL_WIKI)).toEqual({ ok: 1 });
    const init = fetch.mock.calls[0][1]!;
    expect((init.headers as Record<string, string>)['User-Agent']).toMatch(
      /^FlyWise/,
    );
  });

  it('un cuerpo vacío es null (GDACS sin eventos)', async () => {
    const { pedir } = cliente(respuesta(200, '  '));
    expect(await pedir(URL_WIKI)).toBeNull();
  });

  it('ante un 429 no reintenta y pausa el host el tiempo pedido', async () => {
    const { pedir, fetch, avanzar } = cliente(
      respuesta(429, '', { 'Retry-After': '30' }),
      respuesta(200, '{"ok":1}'),
    );
    await expect(pedir(URL_WIKI)).rejects.toMatchObject({
      transitorio: true,
      reintentarEnSegundos: 30,
    });
    expect(fetch).toHaveBeenCalledTimes(1);
    await expect(pedir(URL_WIKI)).rejects.toBeInstanceOf(ErrorFuente);
    expect(fetch).toHaveBeenCalledTimes(1);
    avanzar(30_000);
    expect(await pedir(URL_WIKI)).toEqual({ ok: 1 });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('clasifica los errores: 5xx y caídas de red son transitorios; 4xx no', async () => {
    const { pedir } = cliente(
      respuesta(503),
      new TypeError('fetch failed'),
      respuesta(404),
    );
    await expect(pedir(URL_WIKI)).rejects.toMatchObject({ transitorio: true });
    await expect(pedir(URL_WIKI)).rejects.toMatchObject({ transitorio: true });
    await expect(pedir(URL_WIKI)).rejects.toMatchObject({ transitorio: false });
  });
});

describe('segundosDeEspera', () => {
  it('acepta segundos o fecha HTTP y acota el resultado', () => {
    const ahora = Date.parse('2026-12-06T12:00:00Z');
    expect(segundosDeEspera('12', ahora)).toBe(12);
    expect(segundosDeEspera('Sun, 06 Dec 2026 12:02:00 GMT', ahora)).toBe(120);
    expect(segundosDeEspera('999999', ahora)).toBe(900);
    expect(segundosDeEspera(null, ahora)).toBe(60);
    expect(segundosDeEspera('basura', ahora)).toBe(60);
  });
});
