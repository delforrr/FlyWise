import { jest } from '@jest/globals';
import { AdaptadorOag } from './adaptador/adaptador-oag.js';

const consulta = {
  origenCodigo: 'LHR',
  destinoCodigo: 'DUB',
  tipoCodigo: 'IATA' as const,
  periodo: '2026-11',
  fechas: ['2026-11-01', '2026-11-11', '2026-11-21'],
};

/** Responde como OAG: `next` solo cuando el día tiene más vuelos que los de la página. */
function responder(...hayMas: boolean[]) {
  const pendientes = [...hayMas];
  return jest.spyOn(globalThis, 'fetch').mockImplementation(() =>
    Promise.resolve(
      Response.json({
        data: [{}],
        paging: {
          totalCount: 15,
          totalPages: 2,
          next: pendientes.shift() ? '?After=otra' : '',
        },
      }),
    ),
  );
}

async function leer(cursores: string[] = []) {
  const obtenidos: (string | undefined)[] = [];
  const adaptador = new AdaptadorOag(() => 'fixture');
  for await (const { cursor } of adaptador.leerLotes({ consulta, cursores }))
    obtenidos.push(cursor?.valor);
  return obtenidos;
}

const salidas = (fetch: ReturnType<typeof responder>) =>
  fetch.mock.calls.map(([url]) =>
    new URL(url as string).searchParams.get('DepartureDateTime'),
  );

describe('Muestra de OAG por franjas horarias', () => {
  afterEach(() => jest.restoreAllMocks());

  it('si el día no entra en una página, las otras fechas leen la tarde y la noche', async () => {
    const fetch = responder(true, true, false);
    await leer();
    expect(salidas(fetch)).toEqual([
      '2026-11-01',
      '2026-11-11T12:00/2026-11-11T23:59',
      '2026-11-21T17:00/2026-11-21T23:59',
    ]);
  });

  it('si el día entra en una página, lee completas las tres fechas', async () => {
    const fetch = responder(false, false, false);
    await leer();
    expect(salidas(fetch)).toEqual(consulta.fechas);
  });

  it('si recién la segunda fecha no entra, la tercera lee la noche', async () => {
    const fetch = responder(false, true, false);
    await leer();
    expect(salidas(fetch)).toEqual([
      '2026-11-01',
      '2026-11-11',
      '2026-11-21T17:00/2026-11-21T23:59',
    ]);
  });

  it.each([1, 2])(
    'reanudar tras la página %i conserva la franja que tocaba',
    async (leidas) => {
      responder(true, false, false);
      const cursores = (await leer()).slice(0, leidas) as string[];
      jest.restoreAllMocks();
      const fetch = responder(false, false);
      await leer(cursores);
      expect(salidas(fetch)).toEqual(
        [
          '2026-11-11T12:00/2026-11-11T23:59',
          '2026-11-21T17:00/2026-11-21T23:59',
        ].slice(leidas - 1),
      );
    },
  );
});
