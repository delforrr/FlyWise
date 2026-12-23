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

  it('arma lotes de diez sin tocar la reserva de llamadas', () => {
    expect(proximoLote(estado, 1000)).toHaveLength(10);
    expect(proximoLote(estado, 107)).toHaveLength(2);
    expect(proximoLote(estado, 100)).toHaveLength(0);
    expect(proximoLote({ ...estado, cargadas: 299 }, null)).toHaveLength(1);
  });

  it('no sigue la tanda tras un corte ni pasada la media hora', () => {
    const lote = (tramo: string) => ({
      estado: 'completed',
      resultado: { tramos: [{ estado: tramo }] },
      hasta: 10,
    });
    expect(tandaContinua(lote('completo'), 5)).toBe(true);
    expect(tandaContinua(lote('completo'), 11)).toBe(false);
    expect(tandaContinua(lote('interrumpido'), 5)).toBe(false);
  });
});
