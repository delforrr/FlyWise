import { firstValueFrom, take, toArray } from 'rxjs';
import type { HistorialEjecucionesRepository } from '../ejecuciones/historial-ejecuciones.repository.js';
import type { ConteosCola, LecturaColas } from './lectura-colas.js';
import { MonitoreoService } from './monitoreo.service.js';

const cola = (nombre: string): ConteosCola => ({
  nombre,
  pausada: false,
  trabajos: { waiting: 1, active: 2, completed: 3, failed: 4, delayed: 5 },
});

function crear({
  colas = [cola('etl-queue')],
  activas = [] as object[],
}: { colas?: ConteosCola[]; activas?: object[] } = {}) {
  const lectura = {
    conteos: jest.fn().mockResolvedValue(colas),
    proximasEjecuciones: jest.fn(),
  } satisfies LecturaColas;
  const repositorio = {
    activasConServicio: jest.fn().mockResolvedValue(activas),
  };
  const servicio = new MonitoreoService(
    lectura,
    repositorio as unknown as HistorialEjecucionesRepository,
  );
  return { servicio, lectura, repositorio };
}

describe('MonitoreoService', () => {
  it('combina los conteos de colas con el avance real de las ejecuciones activas', async () => {
    const { servicio } = crear({
      activas: [
        {
          id: 'e1',
          servicioId: 's1',
          estado: 'running',
          periodo: '2026-01',
          intento: 0,
          filasProcesadas: 25,
          filasDescartadas: 0,
          filasTotales: 100,
          iniciadoEn: null,
          servicio: { proveedor: 'BTS', nombre: 'BTS mensual' },
        },
        {
          id: 'e2',
          servicioId: 's2',
          estado: 'pending',
          periodo: null,
          intento: 0,
          filasProcesadas: 0,
          filasDescartadas: 0,
          filasTotales: 0,
          iniciadoEn: null,
          servicio: null,
        },
      ],
    });
    const instantanea = await servicio.instantanea();
    expect(instantanea.colas).toEqual([cola('etl-queue')]);
    expect(instantanea.ejecuciones).toEqual([
      expect.objectContaining({
        id: 'e1',
        proveedor: 'BTS',
        servicioNombre: 'BTS mensual',
        progresoPercent: 25,
      }),
      expect.objectContaining({
        id: 'e2',
        proveedor: null,
        progresoPercent: null,
      }),
    ]);
  });

  it('emite una instantánea periódica y la comparte entre clientes', async () => {
    const { servicio, lectura } = crear();
    const flujo = servicio.flujo(5);
    const [a, b] = await Promise.all([
      firstValueFrom(flujo.pipe(take(2), toArray())),
      firstValueFrom(flujo.pipe(take(2), toArray())),
    ]);
    expect(a.map((e) => e.type)).toEqual(['instantanea', 'instantanea']);
    expect(b).toHaveLength(2);
    // Dos clientes simultáneos no duplican las lecturas.
    expect(lectura.conteos.mock.calls.length).toBeLessThanOrEqual(3);
  });

  it('deja de leer cuando se va el último cliente', async () => {
    const { servicio, lectura } = crear();
    await firstValueFrom(servicio.flujo(5));
    const llamadas = lectura.conteos.mock.calls.length;
    await new Promise((resolver) => setTimeout(resolver, 30));
    expect(lectura.conteos.mock.calls.length).toBe(llamadas);
  });

  it('ante un fallo de lectura emite un evento error y el flujo sigue vivo', async () => {
    const { servicio, lectura } = crear();
    lectura.conteos.mockRejectedValueOnce(new Error('Redis caído'));
    const eventos = await firstValueFrom(
      servicio.flujo(5).pipe(take(2), toArray()),
    );
    expect(eventos[0]).toEqual({
      type: 'error',
      data: { mensaje: 'No se pudo leer el estado de las colas.' },
    });
    expect(eventos[1].type).toBe('instantanea');
  });
});
