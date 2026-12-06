import { describe, it, expect, vi } from 'vitest';
import { useCatalog } from '../../app/features/map/composables/useCatalog';
import { mapAeropuerto } from '../../app/shared/utils/aeropuerto';
import { useFiltroPuntualidad } from '../../app/features/map/composables/useFiltroPuntualidad';
import { mapRutaMapa } from '../../app/shared/utils/rutaMapa';
import { lecturaFixture, rutaMapaFixture, extremoFixture } from '../fixtures/lecturaMapa';

const airport = { id: 'uuid-a', nombre: 'Unnamed code', ciudad: null, nombrePais: 'Argentina', iata: null, icao: null, latitud: 0, longitud: -58, cantidadRutas: 2 };
const ruta = rutaMapaFixture(extremoFixture('uuid-a', null, { icao: 'SAEZ' }), 'uuid-b', { otp15: 0, nivel: 'BAJA' });

describe('Lectura de rutas del catálogo', () => {
  it('usa identidades internas y conserva coordenadas en cero sin exigir códigos', () => {
    expect(mapAeropuerto(airport)).toMatchObject({ id: 'uuid-a', iata: 'Unnamed code', coordenadas: [-58, 0] });
    expect(mapAeropuerto({ ...airport, icao: 'SAEZ' }).iata).toBe('SAEZ');
  });

  it('adapta la ruta sin recalcular su puntualidad y nombra las aerolíneas agrupadas', () => {
    const vista = mapRutaMapa({ ...ruta, aerolineas: [{ iata: null, nombre: 'Uno' }, { iata: 'DO', nombre: 'Dos' }] });
    expect(vista).toMatchObject({ origen: { id: 'uuid-a', iata: 'SAEZ' }, destino: { id: 'uuid-b' }, primaryAirline: '2 aerolíneas', flightType: 'direct' });
    expect(vista.aerolineas[0]).toEqual({ codigoAerolinea: '—', nombreAerolinea: 'Uno' });
    expect(vista.puntualidad).toBe(ruta.puntualidad);
  });

  it('envía el filtro de puntualidad y registra los aeropuertos y el período devueltos', async () => {
    const fetcher = vi.fn().mockResolvedValue(lecturaFixture([ruta], '2026-07'));
    vi.stubGlobal('$fetch', fetcher);
    useFiltroPuntualidad().filtro.value = { fecha: '2026-07-10', aerolineaId: 'ar', riesgoMaximo: 40 };
    const catalog = useCatalog();
    await catalog.loadRoutes('uuid-a', 'uuid-b');
    expect(fetcher).toHaveBeenCalledExactlyOnceWith('/api/rutas/explorar', expect.objectContaining({
      query: { origenId: 'uuid-a', destinoId: 'uuid-b', fecha: '2026-07-10', aerolineaId: 'ar', riesgoMaximo: 40, limit: 100, incluirRegreso: 'true' },
    }));
    expect(catalog.rutas.value[0]?.puntualidad.resultado).toEqual({ otp15: 0, nivel: 'BAJA', tasaCancelacion: null, demoraPromedioMin: null });
    expect(catalog.aeropuertos.value.map(a => a.id)).toEqual(['uuid-a', 'uuid-b']);
    expect(useFiltroPuntualidad().periodoVigente.value).toBe('2026-07');
  });

  it('vuelve a leer al cambiar el filtro y no repite una lectura vigente', async () => {
    const fetcher = vi.fn().mockResolvedValue(lecturaFixture([ruta])); vi.stubGlobal('$fetch', fetcher);
    const catalog = useCatalog();
    await catalog.loadRoutes('uuid-a'); await catalog.loadRoutes('uuid-a');
    expect(fetcher).toHaveBeenCalledTimes(1);
    useFiltroPuntualidad().filtro.value.fecha = '2026-06-15';
    await catalog.loadRoutes('uuid-a');
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('conserva las rutas del par mientras relee por un cambio de filtro', async () => {
    let finish: (value: unknown) => void = () => {};
    const fetcher = vi.fn().mockResolvedValueOnce(lecturaFixture([ruta])).mockReturnValueOnce(new Promise(r => { finish = r; }));
    vi.stubGlobal('$fetch', fetcher);
    const catalog = useCatalog();
    await catalog.loadRoutes('uuid-a', 'uuid-b');
    useFiltroPuntualidad().filtro.value.aerolineaId = 'ar';
    const relectura = catalog.loadRoutes('uuid-a', 'uuid-b');
    expect(catalog.rutas.value).toHaveLength(1);
    finish(lecturaFixture([])); await relectura;
    expect(catalog.rutas.value).toEqual([]);
  });

  it('conserva solo la respuesta más reciente cuando terminan desordenadas', async () => {
    let finish: (value: unknown) => void = () => {};
    const pending = new Promise(resolve => { finish = resolve; });
    const fetcher = vi.fn().mockReturnValueOnce(pending).mockResolvedValueOnce(lecturaFixture([])); vi.stubGlobal('$fetch', fetcher);
    const catalog = useCatalog(); const first = catalog.loadRoutes('uuid-a');
    await catalog.loadRoutes('uuid-b'); finish(lecturaFixture([ruta])); await first;
    expect(catalog.rutas.value).toEqual([]);
  });

  it('permite reintentar una lectura fallida', async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(new Error('unavailable')).mockResolvedValueOnce(lecturaFixture([ruta])); vi.stubGlobal('$fetch', fetcher);
    const catalog = useCatalog();
    await catalog.loadRoutes('uuid-a'); await catalog.loadRoutes('uuid-a');
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(catalog.rutas.value).toHaveLength(1);
  });
});
