import { jest } from '@jest/globals';
import { demoraReintentoOag } from './cola-oag.js';
import { describirCausaOag, paginasOag } from './adaptador/flight-info.js';
import { AdaptadorOag } from './adaptador/adaptador-oag.js';
import { cuotaOag } from './cuota-oag.js';

const consulta = {
  origenCodigo: 'AEP',
  destinoCodigo: 'COR',
  tipoCodigo: 'IATA' as const,
  periodo: '2026-10',
};

describe('Reintentos del adaptador OAG', () => {
  afterEach(() => jest.restoreAllMocks());

  it('usa páginas de 100 y conserva el tamaño al reanudar con otra configuración', async () => {
    const fetch = jest.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      if (typeof url !== 'string') throw new Error('Se esperaba una URL');
      const after = new URL(url).searchParams.get('After');
      const desplazamiento = Number(after ?? 0);
      const siguiente = desplazamiento + 100;
      return Promise.resolve(
        Response.json({
          data: Array.from(
            { length: Math.min(100, 492 - desplazamiento) },
            () => ({}),
          ),
          paging: {
            totalCount: 492,
            ...(after === null ? { totalPages: 5 } : {}),
            next: siguiente < 492 ? `?After=${siguiente}` : '',
          },
        }),
      );
    });
    const inicial = new AdaptadorOag(() => 'fixture', 100);
    const lectura = inicial.leerLotes({ consulta, cursores: [] });
    const { value: primera } = await lectura.next();
    await lectura.return(undefined);
    if (!primera?.cursor) throw new Error('Se esperaba un cursor');
    const { valor, limitePagina, totalEsperado, paginasEsperadas } =
      primera.cursor;
    expect(limitePagina).toBe(100);
    expect(paginasEsperadas).toBe(5);
    const reanudada = new AdaptadorOag(() => 'fixture', 10);
    let total = primera.filas.length;
    for await (const lote of reanudada.leerLotes({
      consulta,
      cursores: [valor],
      filasPrevias: total,
      limitePagina,
      totalEsperado,
      paginasEsperadas,
    }))
      total += lote.filas.length;
    expect(total).toBe(492);
    expect(fetch).toHaveBeenCalledTimes(5);
    for (const [url] of fetch.mock.calls)
      expect(url).toMatch(/[?&]Limit=100(?:&|$)/);
  });

  it('mantiene Limit=10 al reanudar un checkpoint anterior al cambio', async () => {
    const fetch = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(Response.json({ data: [] }));
    const adaptador = new AdaptadorOag(() => 'fixture', 100);
    await adaptador.leerLotes({ consulta, cursores: ['anterior'] }).next();
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining('Limit=10&After=anterior'),
      expect.any(Object),
    );
  });

  it('reserva antes de descargar y comunica Retry-After a la cuota compartida', async () => {
    const ahora = Date.parse('2026-11-13T12:00:00Z');
    jest.spyOn(Date, 'now').mockReturnValue(ahora);
    const comando = () => jest.fn<(...args: unknown[]) => Promise<unknown>>();
    const redis = {
      set: comando().mockResolvedValueOnce(null).mockResolvedValue('OK'),
      pttl: comando().mockResolvedValueOnce(1),
      eval: comando().mockResolvedValueOnce(0),
    };
    const cuota = cuotaOag(redis as never, 'fixture', 125);
    const fetch = jest.spyOn(globalThis, 'fetch').mockImplementationOnce(() => {
      expect(redis.set).toHaveBeenCalledTimes(2);
      return Promise.resolve(
        new Response(null, { status: 429, headers: { 'Retry-After': '300' } }),
      );
    });
    await expect(
      paginasOag(consulta, 'fixture', { cuota }).next(),
    ).rejects.toMatchObject({ reintentarDesde: ahora + 300_000 });
    expect(fetch).toHaveBeenCalledTimes(1);
    await cuotaOag(redis as never, 'fixture', 125).reservar();
    const llave = expect.stringMatching(/^flywise:oag:cuota:[a-f0-9]{64}$/);
    expect(redis.eval).toHaveBeenCalledWith(
      expect.any(String),
      1,
      llave,
      300_000,
    );
    expect(redis.eval.mock.calls[0]?.[2]).toBe(redis.set.mock.calls[0]?.[0]);
    expect(redis.set.mock.calls[2]?.[0]).toBe(redis.set.mock.calls[0]?.[0]);
  });

  it('repite la misma página tras un 429 breve', async () => {
    const fetch = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(null, { status: 429, headers: { 'Retry-After': '0' } }),
      )
      .mockResolvedValueOnce(Response.json({ data: [{}] }));
    await expect(paginasOag(consulta, 'fixture').next()).resolves.toMatchObject(
      { value: { filas: [{}], cursor: null } },
    );
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[1]?.[0]).toBe(fetch.mock.calls[0]?.[0]);
  });

  it('deja de repetir ante 429 consecutivos', async () => {
    const fetch = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(() =>
        Promise.resolve(
          new Response(null, { status: 429, headers: { 'Retry-After': '0' } }),
        ),
      );
    await expect(paginasOag(consulta, 'fixture').next()).rejects.toThrow(
      'Cuota de OAG agotada',
    );
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it('pagina con un enlace absoluto sin barra final', async () => {
    const fetch = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        Response.json({
          data: [{}],
          paging: {
            next: 'https://api.oag.com/flight-instances?After=pag2',
            totalCount: 2,
          },
        }),
      )
      .mockResolvedValueOnce(
        Response.json({ data: [{}], paging: { next: '', totalCount: 2 } }),
      );
    const paginas = paginasOag(consulta, 'fixture');
    await expect(paginas.next()).resolves.toMatchObject({
      value: { cursor: 'pag2' },
    });
    await expect(paginas.next()).resolves.toMatchObject({
      value: { filas: [{}], cursor: null },
    });
    await expect(paginas.next()).resolves.toMatchObject({ done: true });
    expect(fetch).toHaveBeenNthCalledWith(
      2,
      expect.stringMatching(
        /^https:\/\/api\.oag\.com\/flight-instances\?.*&After=pag2$/,
      ),
      expect.any(Object),
    );
  });

  it('clasifica fallos de red y usa espera exponencial sin Retry-After', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockRejectedValueOnce(new TypeError('fetch'));
    const error = await paginasOag(consulta, 'fixture')
      .next()
      .catch((error: Error) => error);
    expect(error).toBeInstanceOf(Error);
    if (!(error instanceof Error))
      throw new Error('Se esperaba un fallo de red');
    expect(demoraReintentoOag(1, 'oag', error)).toBe(2000);
    expect(demoraReintentoOag(2, 'oag', error)).toBe(4000);
  });

  it('conserva el tipo y código de la causa sin copiar su mensaje', async () => {
    const causa = Object.assign(new Error('https://secreto'), {
      code: 'ECONNRESET',
    });
    jest
      .spyOn(globalThis, 'fetch')
      .mockRejectedValueOnce(new TypeError('fetch', { cause: causa }));
    const error = await paginasOag(consulta, 'fixture')
      .next()
      .catch((error: Error) => error);
    if (!(error instanceof Error)) throw new Error('Se esperaba un fallo');
    expect(describirCausaOag(error)).toBe('TypeError <- Error (ECONNRESET)');
  });

  it('respeta Retry-After de un error 503 en formato fecha HTTP', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-13T12:00:00Z'));
    jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(null, {
        status: 503,
        headers: { 'Retry-After': 'Fri, 13 Nov 2026 12:01:00 GMT' },
      }),
    );
    const error = await paginasOag(consulta, 'fixture')
      .next()
      .catch((error: Error) => error);
    if (!(error instanceof Error)) throw new Error('Se esperaba HTTP 503');
    expect(error.message).toBe('OAG respondió HTTP 503');
    expect(demoraReintentoOag(1, 'oag', error)).toBe(60_000);
  });

  it('descarta un cursor repetido sin reintentos', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      Response.json({
        data: [],
        paging: { next: '?After=repetido' },
      }),
    );
    const error = await paginasOag(consulta, 'fixture', {
      cursores: ['repetido'],
    })
      .next()
      .catch((error: Error) => error);
    if (!(error instanceof Error))
      throw new Error('Se esperaba un cursor inválido');
    expect(error.message).toContain('cursor de paginación inválido');
    expect(error.message).toContain('cursor repetido: true');
    expect(error.message).not.toContain('After=repetido');
    expect(demoraReintentoOag(1, 'oag', error)).toBe(-1);
  });
});

it('rechaza una página final con menos filas que el total informado tras reanudar', async () => {
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(
      Response.json({ data: [{}], paging: { next: '', totalCount: 4 } }),
    );
  try {
    await expect(
      paginasOag(consulta, 'fixture', {
        cursores: ['anterior'],
        filas: 2,
      }).next(),
    ).rejects.toThrow(
      'La paginación de OAG no coincide con el total informado en página 2 (3 de 4 filas)',
    );
  } finally {
    fetch.mockRestore();
  }
});

it('conserva el total esperado al reanudar cuando la página final lo omite', async () => {
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(Response.json({ data: [{}] }));
  try {
    await expect(
      paginasOag(consulta, 'fixture', {
        cursores: ['anterior'],
        filas: 2,
        totalEsperado: 4,
      }).next(),
    ).rejects.toThrow(
      'La paginación de OAG no coincide con el total informado',
    );
  } finally {
    fetch.mockRestore();
  }
});
