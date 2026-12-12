import { describe, expect, it, vi } from 'vitest';
import { createTramosService, periodoDeFiltros } from '../../app/shared/services/tramosFuente';
import type { FiltrosTramos } from '../../app/shared/types/tramos';

const filtros: FiltrosTramos = { anio: '2026', mes: '', origenId: null, destinoId: 'd1', aerolineaId: null };

describe('tramos de una fuente', () => {
  it('pide el año completo cuando no hay mes y el mes cuando se elige', () => {
    expect(periodoDeFiltros(filtros)).toBe('2026');
    expect(periodoDeFiltros({ ...filtros, mes: '03' })).toBe('2026-03');
    expect(periodoDeFiltros({ ...filtros, anio: '' })).toBe('');
  });

  it('consulta /puntualidad de la fuente con el período y sin filtros vacíos', async () => {
    const request = vi.fn().mockResolvedValue({ datos: [], total: 0, pagina: 1, limite: 20 });
    await createTramosService(request, '/administracion/bts').listar({ ...filtros, mes: '03' }, 2);
    const [ruta, opciones] = request.mock.calls[0]!;
    expect(ruta).toBe('/administracion/bts/puntualidad');
    expect(opciones.query).toMatchObject({ periodo: '2026-03', destinoId: 'd1', pagina: 2 });
    expect(opciones.query.origenId).toBeUndefined();
  });
});
