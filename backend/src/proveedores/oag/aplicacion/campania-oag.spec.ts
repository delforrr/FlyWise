import type { CoberturaTramo } from '../../../operaciones/dominio/cobertura.js';
import {
  estadoCampania,
  planMensualOag,
  proximoLote,
  tandaContinua,
} from './campania-oag.js';

const plan = Array.from({ length: 15 }, (_, n) => ({
  origenId: `o${n}`,
  destinoId: 'd',
}));
const cobertura = (
  origenId: string,
  estado: CoberturaTramo['estado'],
): CoberturaTramo => ({
  origenId,
  destinoId: 'd',
  estado,
  filas: 1,
  filasEsperadas: null,
  hasta: null,
});

const aeropuerto = (iata: string, codigoIso: string) => ({
  id: iata,
  codigo: iata,
  iata,
  paisId: codigoIso,
  codigoIso,
  conexiones: 1,
});
const par = (a: [string, string], b: [string, string]) => ({
  a: aeropuerto(...a),
  b: aeropuerto(...b),
  aerolineas: 1,
  ida: true,
  vuelta: false,
});

describe('planMensualOag', () => {
  it('no gasta llamadas en lo que publican completo el BTS y ANAC Brasil', () => {
    const rutas = planMensualOag(
      [
        par(['ATL', 'US'], ['LAX', 'US']),
        par(['BSB', 'BR'], ['GRU', 'BR']),
        par(['EZE', 'AR'], ['GRU', 'BR']),
        par(['JFK', 'US'], ['LHR', 'GB']),
        par(['AEP', 'AR'], ['COR', 'AR']),
      ],
      [],
    );
    expect(rutas.map((t) => `${t.origenId}-${t.destinoId}`).sort()).toEqual([
      'AEP-COR',
      'JFK-LHR',
    ]);
  });

  it('conserva las rutas fijas que elige el administrador', () => {
    const fija = { origenId: 'BSB', destinoId: 'GRU' };
    expect(planMensualOag([par(['BSB', 'BR'], ['GRU', 'BR'])], [fija])).toEqual(
      [fija],
    );
  });
});

describe('Carga mensual de OAG', () => {
  const estado = estadoCampania(plan, '2026-12', {
    delMes: [cobertura('o0', 'completo'), cobertura('o1', 'sin-cuota')],
    sinDatos: new Set(['o2/d']),
  });

  it('deja pendiente lo no leído y saltea las rutas sin datos', () => {
    expect(estado.cargadas).toBe(1);
    expect(estado.sinDatos).toBe(1);
    expect(estado.pendientes.map((t) => t.origenId).slice(0, 2)).toEqual([
      'o1',
      'o3',
    ]);
  });

  const renuevaEn = '2027-01-01T00:00:00.000Z';
  const lote = (
    restantes: number | null,
    { cargadas = 1, ahora = '2026-12-07T04:00:00Z' } = {},
  ) =>
    proximoLote(
      { ...estado, cargadas },
      { restantes, renuevaEn },
      Date.parse(ahora),
    );

  it('arma lotes de diez sin tocar la reserva de llamadas', () => {
    expect(lote(1000)).toHaveLength(10);
    expect(lote(107)).toHaveLength(2);
    expect(lote(100)).toHaveLength(0);
    expect(lote(null, { cargadas: 299 })).toHaveLength(1);
  });

  it('gasta la reserva y pasa el objetivo si la cuota vence en tres días', () => {
    const ahora = '2026-12-29T00:00:00Z';
    expect(lote(100, { ahora: '2026-12-28T23:59:59Z' })).toHaveLength(0);
    expect(lote(100, { ahora })).toHaveLength(10);
    expect(lote(100, { ahora, cargadas: 300 })).toHaveLength(10);
    expect(lote(8, { ahora })).toHaveLength(2);
    expect(lote(2, { ahora })).toHaveLength(0);
  });

  it('sin límite de llamadas no hay nada por vencer: rige el objetivo', () => {
    const ahora = '2026-12-31T00:00:00Z';
    expect(lote(null, { ahora, cargadas: 300 })).toHaveLength(0);
  });

  it('no sigue la tanda tras un corte ni pasada la media hora', () => {
    const terminado = (tramo: string) => ({
      estado: 'completed',
      resultado: { tramos: [{ estado: tramo }] },
      hasta: 10,
    });
    expect(tandaContinua(terminado('completo'), 5)).toBe(true);
    expect(tandaContinua(terminado('completo'), 11)).toBe(false);
    expect(tandaContinua(terminado('interrumpido'), 5)).toBe(false);
  });
});
