import {
  desglosarFuentes,
  EstadisticasService,
  PROVEEDORES,
  resumirPorEndpoint,
} from './estadisticas.service.js';
import type { EstadisticasRepository } from './estadisticas.repository.js';

describe('estadísticas del sistema', () => {
  it('lista todas las fuentes aunque no hayan aportado nada', () => {
    const fuentes = desglosarFuentes(
      [
        {
          proveedor: 'BTS',
          registros: 900,
          publicaciones: 3,
          ultimoPeriodo: '2026-03',
          ultimaPublicacion: '2026-04-02 10:00:00',
        },
      ],
      [
        {
          proveedor: 'OAG',
          ejecucionId: 'e1',
          estado: 'failed',
          creadoEn: '2026-04-01',
          finalizadoEn: null,
        },
      ],
    );
    expect(fuentes.map((f) => f.proveedor)).toEqual([...PROVEEDORES]);
    expect(fuentes[0]).toMatchObject({
      proveedor: 'BTS',
      registros: 900,
      ultimoPeriodo: '2026-03',
    });
    expect(fuentes[1]).toMatchObject({
      proveedor: 'OAG',
      registros: 0,
      ultimaEjecucion: { ejecucionId: 'e1', estado: 'failed' },
    });
    expect(fuentes[2].ultimaEjecucion).toBeNull();
  });

  it('ordena las latencias del endpoint más lento al más rápido y omite los vacíos', () => {
    const resumen = resumirPorEndpoint({
      'GET /api/a': [10, 20, 30],
      'GET /api/b': [200, 250],
      'GET /api/vacio': [],
    });
    expect(resumen.map((r) => r.endpoint)).toEqual([
      'GET /api/b',
      'GET /api/a',
    ]);
    expect(resumen[1]).toMatchObject({ muestras: 3, p50: 20, p95: 30 });
  });

  it('entrega los totales aunque Redis no responda', async () => {
    const repositorio = {
      totales: jest.fn().mockResolvedValue({ vuelos: 1 }),
      almacenamiento: jest
        .fn()
        .mockResolvedValue({ baseBytes: 2048, tablas: [] }),
      aportes: jest.fn().mockResolvedValue([]),
      ultimasEjecuciones: jest.fn().mockResolvedValue([]),
    };
    const servicio = new EstadisticasService(
      repositorio as unknown as EstadisticasRepository,
      { leerMuestras: () => Promise.reject(new Error('sin Redis')) },
    );
    const resultado = await servicio.estadisticas();
    expect(resultado.totales).toEqual({ vuelos: 1 });
    expect(resultado.latencias).toEqual([]);
    expect(resultado.almacenamiento).toEqual({ baseBytes: 2048, tablas: [] });
  });

  it('entrega las demás cifras aunque PostgreSQL no informe tamaños', async () => {
    const repositorio = {
      totales: jest.fn().mockResolvedValue({ vuelos: 1 }),
      almacenamiento: jest.fn().mockRejectedValue(new Error('sin permiso')),
      aportes: jest.fn().mockResolvedValue([]),
      ultimasEjecuciones: jest.fn().mockResolvedValue([]),
    };
    const servicio = new EstadisticasService(
      repositorio as unknown as EstadisticasRepository,
      { leerMuestras: () => Promise.resolve({}) },
    );
    const resultado = await servicio.estadisticas();
    expect(resultado.almacenamiento).toBeNull();
    expect(resultado.totales).toEqual({ vuelos: 1 });
  });
});
