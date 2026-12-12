import { defineComponent } from 'vue';
import { flushPromises, mount } from '@vue/test-utils';
import { expect, it, vi } from 'vitest';
import EtlTriggerModal from '~/features/etl/components/EtlTriggerModal.vue';
import type { ProcesoEtl } from '~/features/etl/types/etl';

vi.mock('~/shared/composables/useBackendRequest', () => ({
  useBackendRequest: () => async () => ({ ultimoMesCerrado: '2026-11', coberturaMensual: '', ultimoMesMensual: '2026-09' }),
}));

const servicio = (tipoFuente: 'archivo' | 'http_stream') => ({
  id: 'p1', nombre: 'Países', estado: 'idle', pausado: false,
  conexion: { tipoFuente, formatoDatos: 'csv' },
}) as ProcesoEtl;

function montar(proceso: ProcesoEtl) {
  return mount(EtlTriggerModal, {
    props: { isOpen: true, proceso },
    global: {
      components: {
        UModal: defineComponent({ props: ['title'], template: '<div><h2>{{ title }}</h2><slot name="body" /><slot name="footer" /></div>' }),
        UBadge: defineComponent({ template: '<span><slot /></span>' }),
        UButton: defineComponent({ props: ['disabled', 'loading'], emits: ['click'], template: '<button type="button" :disabled="disabled" @click="$emit(\'click\')"><slot /></button>' }),
      },
      stubs: { EtlCambiosFuente: true, SelectorMes: true, UFormField: { template: '<div><slot /></div>' } },
    },
  });
}

it('un servicio de archivo exige elegir el archivo y lo envía al confirmar', async () => {
  const wrapper = montar(servicio('archivo'));
  expect(wrapper.text()).toContain('Subir archivo para Países');
  const ejecutar = wrapper.findAll('button').find(b => b.text() === 'Subir y ejecutar')!;
  expect(ejecutar.attributes('disabled')).toBeDefined();

  const archivo = new File(['nombre\nArgentina\n'], 'paises.csv');
  const input = wrapper.get('#etl-archivoCarga');
  Object.defineProperty(input.element, 'files', { value: [archivo] });
  await input.trigger('change');
  expect(ejecutar.attributes('disabled')).toBeUndefined();
  await ejecutar.trigger('click');
  expect(wrapper.emitted('confirm')).toEqual([[{ procesoId: 'p1', archivo }]]);
});

it('un servicio HTTP se sincroniza sin archivo', async () => {
  const wrapper = montar(servicio('http_stream'));
  expect(wrapper.find('#etl-archivoCarga').exists()).toBe(false);
  await wrapper.findAll('button').find(b => b.text() === 'Ejecutar carga')!.trigger('click');
  expect(wrapper.emitted('confirm')).toEqual([[{ procesoId: 'p1' }]]);
});

it('al cargar un catálogo muestra el orden recomendado y marca el paso actual', () => {
  const wrapper = montar({ ...servicio('http_stream'), entidadDestino: 'rutas' });
  expect(wrapper.text()).toContain('Orden recomendado');
  expect(wrapper.get('[aria-current="step"]').text()).toContain('4. Rutas');
});

it('un servicio pausado ofrece reanudar y ejecutar', () => {
  const wrapper = montar({ ...servicio('http_stream'), pausado: true });
  const boton = wrapper.findAll('button').find(b => b.text() === 'Reanudar y ejecutar');
  expect(boton?.attributes('disabled')).toBeUndefined();
});

it('un servicio de operaciones propone el último mes publicado y lo envía', async () => {
  const wrapper = montar({ ...servicio('http_stream'), operacion: { proveedor: 'BTS' } } as ProcesoEtl);
  await flushPromises();
  await wrapper.findAll('button').find(b => b.text() === 'Ejecutar carga')!.trigger('click');
  expect(wrapper.emitted('confirm')).toEqual([[{ procesoId: 'p1', periodo: '2026-09' }]]);
});
