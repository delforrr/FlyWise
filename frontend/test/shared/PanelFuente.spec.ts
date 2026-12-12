import { mount } from '@vue/test-utils';
import { expect, it } from 'vitest';
import PanelFuente from '~/shared/components/fuente/PanelFuente.vue';
import { carga, estadoFuente } from '../fixtures/fuente';

const stubs = {
  UTabs: { props: ['modelValue', 'items'], template: '<div :data-pestana="modelValue" :data-pestanas="items.map((i) => i.label).join(\'|\')" />' },
  UAlert: { props: ['title'], template: '<div role="note">{{ title }}<slot name="actions" /></div>' },
  UButton: { template: '<button @click="$emit(\'click\')"><slot /></button>' },
  ChipsEstadoServicio: true, UProgress: true,
};
const montar = (estado: string) => mount(PanelFuente, {
  props: { nombre: 'OAG', estado: estadoFuente({ ultimaCarga: carga({ estado: estado as 'running' }) }) },
  slots: { configuracion: '<p>config</p>' },
  global: { stubs },
});

it('todas las páginas de proveedor tienen las mismas cuatro pestañas', () => {
  expect(montar('completed').get('[data-pestanas]').attributes('data-pestanas')).toBe('Datos|Historial|Pendientes de vincular|Configuración');
});

it('la carga en curso lleva al historial, y el botón se va una vez ahí', async () => {
  const panel = montar('running');
  expect(panel.get('[data-pestana]').attributes('data-pestana')).toBe('datos');
  await panel.findAll('button').find((b) => b.text() === 'Ver carga en proceso')!.trigger('click');
  expect(panel.get('[data-pestana]').attributes('data-pestana')).toBe('cargas');
  expect(panel.findAll('button').some((b) => ['Ver historial', 'Ver carga en proceso'].includes(b.text()))).toBe(false);
});

it('una carga publicada no ofrece ir al historial', () => {
  expect(montar('completed').findAll('button').some((b) => ['Ver historial', 'Ver carga en proceso'].includes(b.text()))).toBe(false);
});

it('una carga que espera la cuota no se presenta como en curso', () => {
  const panel = mount(PanelFuente, {
    props: { nombre: 'OAG', estado: estadoFuente({ esperaCuotaMs: 4 * 86_400_000, ultimaCarga: carga({ estado: 'running' }) }) },
    slots: { configuracion: '<p>config</p>' },
    global: { stubs },
  });
  expect(panel.get('[role="note"]').text()).toContain('Carga en espera de cuota');
  expect(panel.text()).not.toContain('Carga en curso');
  expect(panel.findAll('button').map((b) => b.text())).toContain('Ver carga en espera');
});
