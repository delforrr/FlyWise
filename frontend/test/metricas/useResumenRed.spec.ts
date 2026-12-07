import { describe, expect, it, vi } from 'vitest';
import { useResumenRed } from '../../app/features/metricas/composables/useResumenRed';
import { createResumenService } from '../../app/features/metricas/services/resumenService';

const resumen = { periodo: '2026-10', otp15: 81.25, nivel: 'MEDIA', rutasConMetrica: 120, aerolineasConMetrica: 14 };

describe('resumenService', () => {
  it('lee el resumen público de la red', async () => {
    const request = vi.fn().mockResolvedValue(resumen);
    await expect(createResumenService(request).resumen()).resolves.toEqual(resumen);
    expect(request).toHaveBeenCalledWith('/metricas/resumen');
  });
});

describe('useResumenRed', () => {
  it('carga el resumen una sola vez', async () => {
    const fetcher = vi.fn().mockResolvedValue(resumen);
    vi.stubGlobal('$fetch', fetcher);
    const red = useResumenRed();
    await red.cargar();
    await red.cargar();
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith('/api/metricas/resumen', expect.anything());
    expect(red.resumen.value).toEqual(resumen);
    expect(red.sinDatos.value).toBe(false);
    expect(red.error.value).toBe(false);
  });

  it('distingue la red sin puntualidad publicada de un error', async () => {
    vi.stubGlobal('$fetch', vi.fn().mockResolvedValue({ periodo: null, otp15: null, nivel: 'SIN_DATOS', rutasConMetrica: 0, aerolineasConMetrica: 0 }));
    const vacia = useResumenRed();
    await vacia.cargar();
    expect(vacia.sinDatos.value).toBe(true);
    expect(vacia.error.value).toBe(false);
  });

  it('marca el error y permite reintentar', async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(new Error('502')).mockResolvedValueOnce(resumen);
    vi.stubGlobal('$fetch', fetcher);
    const red = useResumenRed();
    await red.cargar();
    expect(red.error.value).toBe(true);
    expect(red.cargando.value).toBe(false);
    await red.cargar();
    expect(red.error.value).toBe(false);
    expect(red.resumen.value).toEqual(resumen);
  });
});
