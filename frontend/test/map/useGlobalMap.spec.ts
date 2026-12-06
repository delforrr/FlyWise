import { describe, it, expect, vi } from 'vitest';
import { useGlobalMap } from '../../app/features/map/composables/useGlobalMap';
import { useCatalog } from '../../app/features/map/composables/useCatalog';
import { useFiltroPuntualidad } from '../../app/features/map/composables/useFiltroPuntualidad';
import { mapRutaMapa } from '../../app/shared/utils/rutaMapa';
import { lecturaFixture, rutaMapaFixture } from '../fixtures/lecturaMapa';
import type { LecturaMapa } from '../../app/shared/types/route';

const ruta = rutaMapaFixture('a', 'b', { otp15: 90, nivel: 'ALTA' });

describe('Mapa global', () => {
  it('usa top 50 por defecto y presenta las rutas que eligió el backend con su puntualidad', async () => {
    const fetcher = vi.fn().mockResolvedValue(lecturaFixture([ruta]));
    vi.stubGlobal('$fetch', fetcher);
    useFiltroPuntualidad().filtro.value = { fecha: '', aerolineaId: 'ar', riesgoMaximo: 100 };
    const map = useGlobalMap();
    expect(map.filter.value).toEqual({ mode: 'global', limit: 50 });
    await map.load();
    expect(fetcher).toHaveBeenCalledWith('/api/rutas/globales', expect.objectContaining({
      query: { mode: 'global', limit: 50, periodo: undefined, aerolineaId: 'ar' },
    }));
    expect(map.visibleRoutes.value).toHaveLength(1);
    expect(map.visibleRoutes.value[0]?.puntualidad.resultado.nivel).toBe('ALTA');
    expect(map.fitTrigger.value).toBe(1);
  });

  it('al recargar por filtro conserva los arcos y la cámara hasta la respuesta', async () => {
    let finish: (value: LecturaMapa) => void = () => {};
    vi.stubGlobal('$fetch', vi.fn().mockResolvedValueOnce(lecturaFixture([ruta])).mockReturnValueOnce(new Promise(r => { finish = r; })));
    const map = useGlobalMap(); await map.load();
    const recarga = map.reload();
    expect(map.visibleRoutes.value).toHaveLength(1);
    finish(lecturaFixture([], '2026-07')); await recarga;
    expect(map.visibleRoutes.value).toEqual([]);
    expect(map.fitTrigger.value).toBe(1);
    expect(useFiltroPuntualidad().periodoVigente.value).toBe('2026-07');
  });

  it('encuadra la carga aunque un cambio de filtro la reemplace antes de responder', async () => {
    vi.stubGlobal('$fetch', vi.fn().mockResolvedValue(lecturaFixture([ruta])));
    const map = useGlobalMap();
    const carga = map.load(); const recarga = map.reload();
    await Promise.all([carga, recarga]);
    expect(map.visibleRoutes.value).toHaveLength(1);
    expect(map.fitTrigger.value).toBe(1);
  });

  it('una lectura de la selección invalida la lectura global atrasada y su período', async () => {
    let finish: (value: LecturaMapa) => void = () => {};
    vi.stubGlobal('$fetch', vi.fn((path: string) => path === '/api/rutas/globales'
      ? new Promise(r => { finish = r; })
      : Promise.resolve(lecturaFixture([ruta], '2026-06'))));
    const map = useGlobalMap(); const global = map.load();
    await useCatalog().loadRoutes('a');
    finish(lecturaFixture([ruta], '2026-08')); await global;
    expect(useFiltroPuntualidad().periodoVigente.value).toBe('2026-06');
    expect(map.visibleRoutes.value).toEqual([]);
    expect(map.loading.value).toBe(false);
  });

  it('ignora éxitos y fallos atrasados sin reemplazar los resultados de la selección', async () => {
    let finish: (value: LecturaMapa) => void = () => {};
    let fail: (error: Error) => void = () => {};
    const first = new Promise<LecturaMapa>(resolve => { finish = resolve; });
    const second = new Promise<LecturaMapa>((_resolve, reject) => { fail = reject; });
    vi.stubGlobal('$fetch', vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(second).mockResolvedValueOnce(lecturaFixture([ruta])));
    const map = useGlobalMap();
    const selection = useCatalog(); selection.rutas.value = [mapRutaMapa(ruta)];
    const old = map.load(); const oldFailure = map.load();
    await map.load(); finish(lecturaFixture([])); fail(new Error('stale')); await Promise.all([old, oldFailure]);
    expect(map.visibleRoutes.value).toHaveLength(1);
    expect(map.error.value).toBeNull();
    expect(map.loading.value).toBe(false);
    expect(selection.rutas.value).toHaveLength(1);
  });

  it('limpia resultados ante un fallo y permite reintentar', async () => {
    vi.stubGlobal('$fetch', vi.fn().mockRejectedValueOnce(new Error('unavailable')).mockResolvedValueOnce(lecturaFixture([ruta])));
    const map = useGlobalMap(); await map.load();
    expect(map.visibleRoutes.value).toEqual([]); expect(map.error.value).not.toBeNull();
    await map.load(); expect(map.error.value).toBeNull(); expect(map.visibleRoutes.value).toHaveLength(1);
  });

  it('filtra países sin continente y permite reintentar tras errores', async () => {
    vi.stubGlobal('$fetch', vi.fn().mockRejectedValueOnce(new Error('paises unavailable')).mockResolvedValueOnce([
      { id: 'ar', nombre: 'Argentina', continent: 'SA' }, { id: 'xx', nombre: 'Unknown', continent: null },
    ]));
    const map = useGlobalMap(); await map.loadCountries();
    expect(map.countriesError.value).toBe('No se pudieron cargar los países.');
    await map.loadCountries(); expect(map.paises.value.map(c => c.id)).toEqual(['ar']);
    expect(map.countriesError.value).toBeNull();
  });
});
