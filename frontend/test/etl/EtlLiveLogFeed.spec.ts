import { mount } from '@vue/test-utils';
import { expect, it } from 'vitest';
import EtlLiveLogFeed from '~/features/etl/components/EtlLiveLogFeed.vue';
import type { EtlLogEntry } from '~/features/etl/types/etl';
import { etiquetaFuente } from '~/features/etl/utils/entidadEtl';

const registro = (id: string, fuente: string, mensaje: string): EtlLogEntry => ({
  id, fuente, mensaje, procesoId: `proceso-${fuente}`, pipelineName: fuente, nivel: 'info', timestamp: '2026-11-01T00:00:00Z',
});

it('nombra las fuentes de catálogo por su entidad y las demás por su proveedor', () => {
  expect(etiquetaFuente('aeropuertos')).toBe('Aeropuertos');
  expect(etiquetaFuente('ANAC')).toBe('ANAC Argentina');
  expect(etiquetaFuente('desconocida')).toBe('desconocida');
});

it('filtra por las fuentes que registraron las ejecuciones', async () => {
  const wrapper = mount(EtlLiveLogFeed, {
    props: { logs: [registro('1', 'aeropuertos', 'Catálogo importado'), registro('2', 'ANAC', 'Mes ANAC importado')] },
    global: {
      stubs: {
        UButton: true, UIcon: true, UInput: true, UTabs: true, UBadge: true, UTooltip: { template: '<slot />' },
        USelect: {
          props: ['modelValue', 'items'],
          emits: ['update:modelValue'],
          template: `<select :value="modelValue" @change="$emit('update:modelValue', $event.target.value)"><option v-for="i in items" :key="i.value" :value="i.value">{{ i.label }}</option></select>`,
        },
      },
    },
  });
  expect(wrapper.findAll('option').map((o) => o.text())).toEqual(['Todas las fuentes', 'Aeropuertos', 'ANAC Argentina']);
  await wrapper.get('select').setValue('ANAC');
  expect(wrapper.text()).toContain('Mes ANAC importado');
  expect(wrapper.text()).not.toContain('Catálogo importado');
});
