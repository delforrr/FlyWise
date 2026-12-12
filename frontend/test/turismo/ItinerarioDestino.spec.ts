import { describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import ItinerarioDestino from '../../app/features/turismo/components/ItinerarioDestino.vue';
import { createTurismoService } from '../../app/features/turismo/services/turismoService';
import { itinerarioFixture, parada } from './fixtures';
import { stubsUi } from './stubs';

const montar = (props: Partial<InstanceType<typeof ItinerarioDestino>['$props']> = {}) =>
  mount(ItinerarioDestino, {
    props: { itinerario: itinerarioFixture(), opciones: [1, 2, 3], dias: 2, conMapa: true, ...props },
    global: { stubs: stubsUi },
  });

describe('ItinerarioDestino', () => {
  it('muestra cada día con sus paradas en orden, la distancia y la popularidad', () => {
    const vista = montar();
    const dias = vista.findAll('ol > li > h3');
    expect(dias.map((d) => d.text())).toEqual([expect.stringContaining('Día 1'), expect.stringContaining('Día 2')]);
    expect(dias[0].text()).toContain('1,4 km entre paradas');
    expect(vista.text()).toContain('A 1,4 km de la anterior');
    expect(vista.text()).toContain('popularidad 40');
    expect(vista.text()).not.toContain('popularidad 0');
  });

  it('cambia los días con botones que indican el elegido', async () => {
    const vista = montar();
    const botones = vista.get('[role="group"]').findAll('button');
    expect(botones.map((b) => b.attributes('aria-pressed'))).toEqual(['false', 'true', 'false']);
    await botones[2].trigger('click');
    expect(vista.emitted('update:dias')).toEqual([[3]]);
  });

  it('los días van en un carril horizontal que las flechas desplazan de a una tarjeta', async () => {
    const vista = montar();
    const carril = vista.get('ol[aria-label^="Días del itinerario"]');
    expect(carril.attributes('tabindex')).toBe('0');
    const scrollBy = vi.fn();
    (carril.element as HTMLElement).scrollBy = scrollBy;
    await vista.get('button[aria-label="Día siguiente"]').trigger('click');
    await vista.get('button[aria-label="Día anterior"]').trigger('click');
    expect(scrollBy.mock.calls.map(([op]) => Math.sign((op as ScrollToOptions).left!))).toEqual([1, -1]);
  });

  it('avisa si alcanzan menos días y solo ofrece el mapa cuando la ficha lo tiene', async () => {
    const vista = montar({ itinerario: itinerarioFixture({ dias: 4 }) });
    expect(vista.text()).toContain('alcanzan para 2 días');
    const enMapa = vista.findAll('button').filter((b) => b.text() === 'Ver en el mapa');
    expect(enMapa).toHaveLength(3);
    await enMapa[0].trigger('click');
    expect(vista.emitted('ver-en-mapa')?.[0]).toEqual([parada('Cabildo', { popularidad: 40 })]);
    await vista.setProps({ conMapa: false });
    expect(vista.findAll('button').filter((b) => b.text() === 'Ver en el mapa')).toHaveLength(0);
  });
});

describe('turismoService.itinerario', () => {
  it('pide el itinerario con los días', async () => {
    const request = vi.fn().mockResolvedValue(itinerarioFixture());
    await createTurismoService(request).itinerario('EZE', 4);
    await flushPromises();
    expect(request).toHaveBeenCalledWith('/destinos/EZE/itinerario', { query: { dias: 4 }, signal: undefined });
  });
});
