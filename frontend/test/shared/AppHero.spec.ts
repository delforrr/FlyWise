import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import AppHero from '../../app/shared/components/layout/AppHero.vue';
import { useResumenRed } from '../../app/features/metricas/composables/useResumenRed';

vi.stubGlobal('useResumenRed', useResumenRed);
const stubs = { UIcon: true, ULink: true };

describe('AppHero', () => {
  it('no promete tiempo real ni probabilidad: los datos son históricos mensuales', async () => {
    vi.stubGlobal('$fetch', vi.fn().mockResolvedValue({ periodo: null, otp15: null, nivel: 'SIN_DATOS', rutasConMetrica: 0, aerolineasConMetrica: 0 }));
    const texto = mount(AppHero, { global: { stubs } }).text();
    expect(texto).not.toMatch(/tiempo real|probabilidad/i);
    expect(texto).toContain('puntualidad histórica');
    expect(texto).not.toContain('88.4');
  });

  it('muestra el OTP-15 real de la red con su período y cobertura', async () => {
    vi.stubGlobal('$fetch', vi.fn().mockResolvedValue({ periodo: '2026-10', otp15: 81.25, nivel: 'MEDIA', rutasConMetrica: 120, aerolineasConMetrica: 14 }));
    const wrapper = mount(AppHero, { global: { stubs } });
    expect(wrapper.text()).toContain('Cargando el promedio de la red');
    await flushPromises();
    expect(wrapper.get('[data-testid="otp-red"]').text()).toBe('81,3\u00a0%');
    expect(wrapper.text()).toContain('octubre de 2026');
    expect(wrapper.find('[data-testid="cobertura-red"]').exists()).toBe(false);
    expect(wrapper.text()).toContain('Destinos Turísticos');
  });

  it('explica la ausencia de datos y el error sin inventar un promedio', async () => {
    vi.stubGlobal('$fetch', vi.fn().mockResolvedValue({ periodo: null, otp15: null, nivel: 'SIN_DATOS', rutasConMetrica: 0, aerolineasConMetrica: 0 }));
    const vacio = mount(AppHero, { global: { stubs } });
    await flushPromises();
    expect(vacio.text()).toContain('Todavía no hay puntualidad publicada');
    expect(vacio.find('[data-testid="otp-red"]').exists()).toBe(false);

    (globalThis as { __clearStateStore?: () => void }).__clearStateStore?.();
    vi.stubGlobal('$fetch', vi.fn().mockRejectedValue(new Error('500')));
    const fallido = mount(AppHero, { global: { stubs } });
    await flushPromises();
    expect(fallido.text()).toContain('no está disponible por ahora');
  });
});
