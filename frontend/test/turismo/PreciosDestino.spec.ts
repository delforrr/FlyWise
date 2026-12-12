import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import PreciosDestino from '../../app/features/turismo/components/PreciosDestino.vue';
import { createTurismoService } from '../../app/features/turismo/services/turismoService';
import { preciosFixture } from './fixtures';
import { stubsUi } from './stubs';

const montar = (precios = preciosFixture()) =>
  mount(PreciosDestino, { props: { precios, origen: 'EZE' }, global: { stubs: stubsUi } });

describe('PreciosDestino', () => {
  it('lista los meses de menor a mayor precio con aerolínea, escalas y fechas locales', () => {
    const filas = montar().findAll('ol > li');
    const texto = (i: number) => filas[i].text().replace(/\s+/g, ' ');
    expect(filas).toHaveLength(2);
    expect(texto(0)).toMatch(/abril de 2027.*830.*Más barato.*Avianca \(AV\) · 1 escala · sale 10\/04, vuelve 24\/04/);
    // Sin nombre en el catálogo queda el código; sin regreso, solo la salida.
    expect(texto(1)).toMatch(/diciembre de 2026.*1\.017.*KL · Directo · sale 23\/12$/);
    expect(filas[1].text()).not.toContain('Más barato');
  });

  it('muestra el origen cotizado por su nombre y cotiza el aeropuerto elegido por su IATA', async () => {
    const vista = montar();
    const selector = vista.get('input[aria-label="Aeropuerto de origen"]');
    expect((selector.element as HTMLInputElement).value).toBe('Ministro Pistarini');
    // El mismo origen o uno sin IATA (la etiqueta cae en el ICAO) no vuelven a cotizar.
    await selector.setValue('eze');
    await selector.setValue('sbgr');
    expect(vista.emitted('update:origen')).toBeUndefined();
    await selector.setValue('cor');
    expect(vista.emitted('update:origen')?.at(-1)).toEqual(['COR']);
  });

  it('sin precios para el origen lo dice y sigue dejando elegir otro', () => {
    const vista = montar(preciosFixture({ origen: 'COR', precios: [] }));
    expect(vista.text()).toContain('no tiene precios recientes de COR a MAD');
    expect(vista.find('input').exists()).toBe(true);
    expect(vista.find('ol').exists()).toBe(false);
  });
});

describe('turismoService.precios', () => {
  it('pide los precios con el origen, u omite el parámetro para usar el del servidor', async () => {
    const request = vi.fn().mockResolvedValue(preciosFixture());
    const servicio = createTurismoService(request);
    await servicio.precios('MAD', 'COR');
    await servicio.precios('MAD', null);
    expect(request.mock.calls).toEqual([
      ['/destinos/MAD/precios', { query: { origen: 'COR' }, signal: undefined }],
      ['/destinos/MAD/precios', { query: { origen: undefined }, signal: undefined }],
    ]);
  });
});
