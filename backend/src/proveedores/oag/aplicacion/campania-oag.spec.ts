import type { CoberturaTramo } from '../../../operaciones/dominio/cobertura.js';
import { estadoCampania, proximoLote, tandaContinua } from './campania-oag.js';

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
