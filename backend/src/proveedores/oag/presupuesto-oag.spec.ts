import { jest } from '@jest/globals';
import { paginasOag } from './adaptador/flight-info.js';
import {
  CredencialOagRechazada,
  FalloTransitorioOag,
} from './adaptador/errores-oag.js';
import {
  consumoOag,
  periodoFacturacionOag,
  PresupuestoOagAgotado,
  type PresupuestoOag,
} from './aplicacion/presupuesto-oag.js';
import { presupuestoOag } from './presupuesto-oag.js';

const consulta = {
  origenCodigo: 'AEP',
  destinoCodigo: 'COR',
  tipoCodigo: 'IATA' as const,
  periodo: '2026-10',
};

function presupuestoFalso(restantes: number) {
  const presupuesto = {
    restantes,
    agotado: false,
    reservar: jest.fn(() => {
      if (presupuesto.agotado || presupuesto.restantes <= 0)
        return Promise.reject(new PresupuestoOagAgotado());
      presupuesto.restantes--;
      return Promise.resolve();
    }),
    agotar: jest.fn(() => {
      presupuesto.agotado = true;
      return Promise.resolve();
    }),
  };
  return presupuesto satisfies PresupuestoOag;
}

describe('Presupuesto mensual de OAG', () => {
  afterEach(() => jest.restoreAllMocks());

  it('consume una llamada por página y no llama a OAG sin presupuesto', async () => {
    const fetch = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(
        Response.json({ data: [{}], paging: { next: '?After=1' } }),
      );
    const presupuesto = presupuestoFalso(1);
    const lectura = paginasOag(consulta, 'fixture', { presupuesto });
    await expect(lectura.next()).resolves.toMatchObject({ done: false });
    await expect(lectura.next()).rejects.toBeInstanceOf(PresupuestoOagAgotado);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(presupuesto.reservar).toHaveBeenCalledTimes(2);
  });

  it('reconoce la cuota agotada en un 403 y deja de reservar', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(
        new Response(
          '{ "statusCode": 403, "message": "Out of call volume quota. Quota will be replenished in 3.04:00:00." }',
          { status: 403 },
        ),
      );
    const presupuesto = presupuestoFalso(10);
    await expect(
      paginasOag(consulta, 'fixture', { presupuesto }).next(),
    ).rejects.toBeInstanceOf(PresupuestoOagAgotado);
    expect(presupuesto.agotar).toHaveBeenCalledTimes(1);
  });

  it('sigue tratando un 403 sin mención de cuota como credencial rechazada', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(
        new Response('{ "message": "Access denied" }', { status: 403 }),
      );
    const presupuesto = presupuestoFalso(10);
    await expect(
      paginasOag(consulta, 'fixture', { presupuesto }).next(),
    ).rejects.toBeInstanceOf(CredencialOagRechazada);
    expect(presupuesto.agotar).not.toHaveBeenCalled();
  });

  it('un fallo al coordinar el presupuesto es transitorio', async () => {
    const fetch = jest.spyOn(globalThis, 'fetch');
    const presupuesto: PresupuestoOag = {
      reservar: () => Promise.reject(new Error('ECONNREFUSED')),
      agotar: () => Promise.resolve(),
    };
    await expect(
      paginasOag(consulta, 'fixture', { presupuesto }).next(),
    ).rejects.toBeInstanceOf(FalloTransitorioOag);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('avisa cada página repetida por un 429 breve', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(null, { status: 429, headers: { 'Retry-After': '0' } }),
      )
      .mockResolvedValueOnce(Response.json({ data: [] }));
    const alRepetir = jest.fn();
    await paginasOag(consulta, 'fixture', { alRepetir }).next();
    expect(alRepetir).toHaveBeenCalledTimes(1);
  });

  it('cuenta en una llave por suscripción y mes calendario UTC', async () => {
    const evalRedis = jest
      .fn<(...args: unknown[]) => Promise<unknown>>()
      .mockResolvedValueOnce(212)
      .mockResolvedValueOnce(-1);
    const presupuesto = presupuestoOag(
      { eval: evalRedis },
      'fixture',
      { limite: 1000 },
      () => new Date('2026-12-31T23:59:59Z'),
    );
    await presupuesto.reservar();
    await expect(presupuesto.reservar()).rejects.toBeInstanceOf(
      PresupuestoOagAgotado,
    );
    expect(evalRedis.mock.calls[0]?.[2]).toMatch(
      /^flywise:oag:consumo:[a-f0-9]{64}:2026-12$/,
    );
    expect(evalRedis.mock.calls[0]?.[3]).toBe(1000);
  });

  it('con límite 0 no cuenta ni limita', async () => {
    const evalRedis = jest.fn<(...args: unknown[]) => Promise<unknown>>();
    const presupuesto = presupuestoOag({ eval: evalRedis }, 'fixture', {
      limite: 0,
    });
    await presupuesto.reservar();
    await presupuesto.agotar();
    expect(evalRedis).not.toHaveBeenCalled();
  });

  it('con día de renovación, el período empieza ese día', () => {
    expect(periodoFacturacionOag(new Date('2026-12-12T23:00:00Z'), 13)).toBe(
      '2026-11',
    );
    expect(periodoFacturacionOag(new Date('2026-12-13T00:00:00Z'), 13)).toBe(
      '2026-12',
    );
    expect(
      consumoOag('2026-12', 0, { limite: 1000, diaRenovacion: 13 }).renuevaEn,
    ).toBe('2027-01-13T00:00:00.000Z');
  });

  it('informa restantes y la renovación del mes siguiente', () => {
    expect(periodoFacturacionOag(new Date('2026-12-07T21:00:00Z'))).toBe(
      '2026-12',
    );
    expect(consumoOag('2026-12', 212, { limite: 1000 })).toEqual({
      periodo: '2026-12',
      usadas: 212,
      limite: 1000,
      restantes: 788,
      renuevaEn: '2027-01-01T00:00:00.000Z',
    });
    expect(consumoOag('2026-12', 1200, { limite: 1000 }).restantes).toBe(0);
    expect(consumoOag('2026-12', 5, { limite: 0 }).restantes).toBeNull();
  });
});
