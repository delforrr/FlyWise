import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import ClimaDestino from '../../app/features/turismo/components/ClimaDestino.vue';
import GraficoClimaMensual from '../../app/features/turismo/components/GraficoClimaMensual.vue';
import { describirMeses, diaCorto, presentacionTiempo } from '../../app/features/turismo/utils/clima';
import { climaFixture } from './fixtures';
import { stubsUi } from './stubs';

const global = { stubs: stubsUi, components: { GraficoClimaMensual } };

describe('utilidades del clima', () => {
  it('describe los meses en tramos, con diciembre y enero seguidos', () => {
    expect(describirMeses([5, 6, 7, 8, 9])).toBe('mayo a septiembre');
    expect(describirMeses([6, 8])).toBe('junio y agosto');
    expect(describirMeses([12, 1, 2, 7])).toBe('diciembre a febrero y julio');
    expect(describirMeses([3])).toBe('marzo');
  });

  it('traduce el código WMO a ícono y texto, con luna de noche', () => {
    expect(presentacionTiempo(0, false)).toEqual({ icono: 'i-lucide-moon', texto: 'Despejado' });
    expect(presentacionTiempo(63).texto).toBe('Lluvia');
    expect(presentacionTiempo(999).texto).toBe('Sin descripción');
  });

  it('nombra el día de la fecha local sin depender de la zona del navegador', () => {
    expect(diaCorto('2026-12-10', false)).toBe('Jue');
    expect(diaCorto('2026-12-10', true)).toBe('Hoy');
  });
});

describe('ClimaDestino', () => {
  it('muestra el tiempo actual, cinco días y la mejor época', () => {
    const wrapper = mount(ClimaDestino, { props: { clima: climaFixture() }, global });
    expect(wrapper.text()).toContain('Parcialmente nublado');
    expect(wrapper.text()).toContain('Mejor época: marzo a abril y octubre a noviembre');
    const dias = wrapper.findAll('[aria-label="Pronóstico de los próximos días"] li');
    expect(dias).toHaveLength(5);
    // Solo el día con probabilidad alta muestra la lluvia.
    expect(dias.filter((d) => d.text().includes('%'))).toHaveLength(1);
  });

  it('la tabla de los promedios marca la mejor época para lectores de pantalla', () => {
    const wrapper = mount(ClimaDestino, { props: { clima: climaFixture() }, global });
    const filas = wrapper.findAll('table tbody tr');
    expect(filas).toHaveLength(12);
    expect(filas[3]!.text()).toContain('abril');
    expect(filas[3]!.text()).toContain('Sí');
    expect(filas[0]!.text()).toContain('No');
  });

  it('sin promedios no dibuja el gráfico ni la mejor época, y aclara el criterio alternativo', () => {
    const sinHistorico = mount(ClimaDestino, { props: { clima: climaFixture({ mensual: null, mejorEpoca: null }) }, global });
    expect(sinHistorico.find('table').exists()).toBe(false);
    expect(sinHistorico.text()).not.toContain('Mejor época');
    const extremo = mount(ClimaDestino, {
      props: { clima: climaFixture({ mejorEpoca: { meses: [1, 2, 12], criterio: 'mas-templados' } }) },
      global,
    });
    expect(extremo.text()).toContain('diciembre a febrero');
    expect(extremo.text()).toContain('los menos extremos');
  });
});
