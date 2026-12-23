import { describe, expect, it } from 'vitest';
import { aplicarAvanceVivo, describirProximaEjecucion, procesoDesdeApi, progresoDe } from '../../app/features/etl/utils/mapeoProcesos';
import { ETIQUETA_ESTADO, estadoVisible, textoAvance } from '../../app/features/etl/utils/estadoEtl';
import type { EjecucionHistorial, StoredPipeline } from '../../app/features/etl/types/etl';

const guardado = { id: 'p1', nombre: 'Rutas', descripcion: '', pausado: false, configuracionProgramacion: { expresionCron: '0 3 * * *', zonaHoraria: 'UTC', tamanoLote: 1000, maximoReintentos: 1, tiempoLimiteSegundos: 60 } } as unknown as StoredPipeline;
const ejecucion = (parte: Partial<EjecucionHistorial>): EjecucionHistorial => ({
  id: 'j1', servicioId: 'p1', proveedor: 'OpenFlights', estado: 'running', intento: 0, filasTotales: 0, filasProcesadas: 0,
  filasInsertadas: 0, filasDescartadas: 0, iniciadoEn: null, finalizadoEn: null, mensajeError: null, durationMs: null, ...parte,
});

describe('progreso de un proceso', () => {
  it('es el porcentaje real, no solo 0 o 100', () => {
    expect(progresoDe(ejecucion({ filasTotales: 200, filasProcesadas: 50 }))).toBe(25);
    expect(procesoDesdeApi(guardado, [ejecucion({ filasTotales: 200, filasProcesadas: 50 })]).progressPercent).toBe(25);
  });

  it('es indeterminado (null) mientras el total se desconoce y 100 al completar', () => {
    expect(progresoDe(ejecucion({ filasTotales: 0, filasProcesadas: 500 }))).toBeNull();
    expect(progresoDe(ejecucion({ estado: 'completed', filasTotales: 10, filasProcesadas: 10 }))).toBe(100);
  });

  it('prefiere el porcentaje que calcula el backend', () => {
    expect(progresoDe(ejecucion({ progresoPercent: 42.5, filasTotales: 1, filasProcesadas: 1 }))).toBe(42.5);
  });

  it('el avance vivo del stream reemplaza al del historial', () => {
    const base = procesoDesdeApi(guardado, [ejecucion({ id: 'j1' })]);
    const vivo = aplicarAvanceVivo(base, [{ id: 'j1', servicioId: 'p1', servicioNombre: null, proveedor: null, estado: 'running', periodo: null, intento: 0, filasProcesadas: 30, filasTotales: 60, progresoPercent: 50, iniciadoEn: null }]);
    expect(vivo).toMatchObject({ filasProcesadas: 30, totalEstimatedRows: 60, progressPercent: 50, estado: 'running' });
    expect(aplicarAvanceVivo(base, [])).toBe(base);
  });
});

describe('carga leída que falta publicar', () => {
  it('sigue en ejecución y figura como «Publicando», no «En espera»', () => {
    const proceso = procesoDesdeApi(guardado, [ejecucion({ estado: 'ready', filasTotales: 10, filasProcesadas: 10 })]);
    expect(proceso.estado).toBe('running');
    expect(ETIQUETA_ESTADO[estadoVisible(proceso)]).toBe('Publicando');
    expect(proceso.currentStepMessage).toBe('Datos leídos, publicando…');
    expect(textoAvance(proceso)).toBe('Datos leídos');
  });

  it('el stream cambia el paso sin releer el historial', () => {
    const leyendo = procesoDesdeApi(guardado, [ejecucion({ estado: 'running' })]);
    expect(ETIQUETA_ESTADO[estadoVisible(leyendo)]).toBe('Sincronizando');
    expect(textoAvance(leyendo)).toBe('Total pendiente');
    const vivo = aplicarAvanceVivo(leyendo, [{ id: 'j1', servicioId: 'p1', servicioNombre: null, proveedor: null, estado: 'ready', periodo: null, intento: 1, filasProcesadas: 10, filasTotales: 10, progresoPercent: 100, iniciadoEn: null }]);
    expect(ETIQUETA_ESTADO[estadoVisible(vivo)]).toBe('Publicando');
  });
});

describe('próxima ejecución', () => {
  it('muestra la fecha real y no la descripción del cron', () => {
    const texto = describirProximaEjecucion('2026-12-07T03:00:00.000Z', 'Todos los días a las 03:00');
    expect(texto).not.toBe('Todos los días a las 03:00');
    expect(texto).toMatch(/2026/);
  });

  it('sin fecha cae a la descripción de la programación', () => {
    expect(describirProximaEjecucion(null, 'Solo manual')).toBe('Solo manual');
    expect(procesoDesdeApi(guardado, []).nextScheduledSync).toBe(procesoDesdeApi(guardado, []).scheduleDescription);
  });
});

it('una carga completada con descarte excesivo no figura al día', () => {
  expect(procesoDesdeApi(guardado, [ejecucion({ estado: 'completed', conAdvertencias: true })]).estado).toBe('advertencia');
});

describe('carga en espera de cuota', () => {
  const enEspera = { ...guardado, esperaCuotaHasta: '2026-12-13T21:27:00.000Z' };
  const viva = { id: 'j1', servicioId: 'p1', servicioNombre: null, proveedor: null, estado: 'running' as const, periodo: null, intento: 0, filasProcesadas: 0, filasTotales: 0, progresoPercent: null, iniciadoEn: null };

  it('una carga abierta que espera la cuota no figura como sincronizando, ni la reactiva el stream', () => {
    const proceso = procesoDesdeApi(enEspera, [ejecucion({ estado: 'running' })]);
    expect(proceso.estado).toBe('espera');
    expect(aplicarAvanceVivo(proceso, [viva]).estado).toBe('espera');
  });

  it('sin carga abierta, la espera de cuota no cambia el estado', () => {
    expect(procesoDesdeApi(enEspera, [ejecucion({ estado: 'completed' })]).estado).toBe('success');
  });
});
