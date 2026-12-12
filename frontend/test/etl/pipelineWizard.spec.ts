import { USelect, UStepper, URadioGroup } from '../shared/stubsNuxtUi';
import { defineComponent } from 'vue';
import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, expect, it, vi } from 'vitest';
import Wizard from '~/features/etl/components/EtlPipelineWizardModal.vue';
import type { ProcesoEtl } from '~/features/etl/types/etl';

const request = vi.hoisted(() => vi.fn());
// La página de servicios monta el monitoreo en vivo: se evita abrir un SSE de red real.
vi.mock('~/features/etl/services/monitoreoService', async (original) => ({
  ...(await original<object>()),
  conectarFlujoMonitoreo: vi.fn(() => new Promise<void>(() => {})),
}));
vi.mock('~/shared/composables/useBackendRequest', () => ({ useBackendRequest: () => request }));

const pipeline = (id: string, nombre: string) => ({
  id, nombre, descripcion: '', icon: 'i-lucide-database',
  entidadDestino: 'aeropuertos',
  conexion: {
    tipoFuente: 'http_stream', metodoHttp: 'GET', formatoDatos: 'csv',
    urlEndpoint: 'https://example.com/airports.csv', separadorCsv: ';', csvConCabecera: false,
    headers: [{ key: 'Authorization', referenciaCredencial: 'API_TOKEN' }],
  },
  mapeoEsquema: [
    { columnaOrigen: 'id', campoDestino: 'idOpenflights' },
    { columnaOrigen: 'ident', campoDestino: 'icao' },
    { columnaOrigen: 'name', campoDestino: 'nombre' },
    { columnaOrigen: 'latitude_deg', campoDestino: 'latitud' },
    { columnaOrigen: 'longitude_deg', campoDestino: 'longitud' },
  ],
  configuracionProgramacion: { expresionCron: '', tamanoLote: 3000, tiempoLimiteSegundos: 150, maximoReintentos: 1 },
}) as ProcesoEtl;

function openWizard() {
  return mount(Wizard, {
    props: { isOpen: true, pipelineToEdit: pipeline('a', 'Listado A') },
    global: {
      components: {
        UModal: defineComponent({ template: '<div><slot name="body" /><slot name="footer" /></div>' }),
        UButton: defineComponent({ template: '<button type="button"><slot /></button>' }),
        UInput: defineComponent({ props: ['modelValue'], template: '<input :value="modelValue">' }),
      },
      stubs: { UIcon: true, USelect, UStepper, URadioGroup, USelectMenu: true, UFormField: true, UTextarea: true, USwitch: true, UBadge: true, UCheckbox: true, UFieldGroup: true, EtlEndpointProbeCard: true, EtlSchemaMapper: true },
    },
  });
}

beforeEach(() => { request.mockReset(); });

it('usa el detalle más reciente y descarta una respuesta anterior', async () => {
  let resolveFirst!: (value: ProcesoEtl) => void;
  const latest = pipeline('b', 'Detalle B');
  request.mockImplementationOnce(() => new Promise(resolve => { resolveFirst = resolve; }));
  request.mockResolvedValueOnce(latest);
  const wrapper = openWizard();
  expect(request).toHaveBeenCalledWith('/etl/procesos/a', { signal: expect.any(AbortSignal) });
  await wrapper.setProps({ pipelineToEdit: pipeline('b', 'Listado B') });
  await flushPromises();
  resolveFirst(pipeline('a', 'Detalle A'));
  await flushPromises();
  expect((wrapper.get('#etl-nombre').element as HTMLInputElement).value).toBe('Detalle B');
  expect(wrapper.get('#etl-urlEndpoint').attributes('value')).toBe(latest.conexion!.urlEndpoint);
  wrapper.unmount();
});

it('muestra el error de detalle y bloquea el formulario', async () => {
  request.mockRejectedValueOnce(new Error('Sin acceso'));
  const wrapper = openWizard();
  await flushPromises();
  expect(wrapper.get('[role=alert]').text()).toContain('Sin acceso');
  expect(wrapper.find('#etl-nombre').exists()).toBe(false);
  expect(wrapper.text()).not.toContain('Guardar Cambios');
  wrapper.unmount();
});

it('permite guardar OurAirports sin exigir campos OpenFlights', async () => {
  const detail = pipeline('a', 'OurAirports');
  detail.conexion!.proveedor = 'ourairports';
  detail.conexion!.csvConCabecera = true;
  detail.mapeoEsquema = [];
  request.mockResolvedValueOnce(detail);
  const wrapper = openWizard();
  await flushPromises();
  await wrapper.findAll('button').find(b => b.text().includes('Paso 4'))!.trigger('click');
  await wrapper.findAll('button').find(b => b.text() === 'Guardar Cambios')!.trigger('click');
  expect(wrapper.emitted('save')).toEqual([[expect.objectContaining({ conexion: expect.objectContaining({ proveedor: 'ourairports' }), mapeoEsquema: [] })]]);
  wrapper.unmount();
});

it.each([false, true])('guarda la configuración y referencias sin cambios (previa: %s)', async legacy => {
  const detail = pipeline('a', legacy ? 'A' : 'Detalle A');
  if (legacy) {
    delete detail.conexion!.csvConCabecera;
    delete detail.conexion!.separadorCsv;
    detail.configuracionProgramacion!.expresionCron = '0 0 4 * * *';
    detail.configuracionProgramacion!.zonaHoraria = 'Asia/Tokyo';
    detail.configuracionProgramacion!.maximoReintentos = 3;
  }
  request.mockResolvedValueOnce(detail);
  const wrapper = openWizard();
  await flushPromises();
  const schedule = wrapper.findAll('button').find(button => button.text().includes('Paso 4'));
  await schedule!.trigger('click');
  const save = wrapper.findAll('button').find(button => button.text() === 'Guardar Cambios');
  await save!.trigger('click');
  expect(wrapper.emitted('save')).toEqual([[expect.objectContaining({
    nombre: detail.nombre,
    descripcion: detail.descripcion,
    entidadDestino: detail.entidadDestino,
    conexion: detail.conexion,
    mapeoEsquema: detail.mapeoEsquema,
    configuracionProgramacion: { zonaHoraria: 'UTC', ...detail.configuracionProgramacion },
  })]]);
  wrapper.unmount();
});

it('terminar de guardar un pipeline anterior no cierra el editor actual', async () => {
  vi.stubGlobal('definePageMeta', vi.fn());
  vi.stubGlobal('useSeoMeta', vi.fn());
  const first = pipeline('a', 'Detalle A');
  const second = pipeline('b', 'Detalle B');
  let finishSave!: () => void;
  request.mockImplementation((path: string, options?: { method?: string }) => {
    if (options?.method === 'PATCH') return new Promise<void>(resolve => { finishSave = resolve; });
    if (path === '/etl/procesos') return Promise.resolve([first, second]);
    return Promise.resolve([]);
  });
  const { useEtlData } = await import('~/features/etl/composables/useEtlData');
  await useEtlData().refresh();
  for (const global of ['definePageMeta', 'useSeoMeta']) vi.stubGlobal(global, vi.fn());
  vi.stubGlobal('useRoute', () => ({ query: {} }));
  vi.stubGlobal('useRouter', () => ({ replace: vi.fn() }));
  const { default: Services } = await import('~/pages/admin/index.vue');
  const { default: ServiceTable } = await import('~/features/etl/components/EtlPipelineList.vue');
  const wrapper = mount(Services, { shallow: true, global: {
    stubs: { UButton: true, UIcon: true, UBadge: true, UCard: true, UAlert: true, ModalesFuente: false },
  } });
  const table = wrapper.findComponent(ServiceTable);
  const wizard = wrapper.findComponent(Wizard);
  table.vm.$emit('accion', 'editar', first);
  await wrapper.vm.$nextTick();
  expect(wizard.props('pipelineToEdit')).toEqual(first);
  wizard.vm.$emit('save', first);
  wizard.vm.$emit('close');
  table.vm.$emit('accion', 'editar', second);
  finishSave();
  await flushPromises();
  expect(wizard.props('pipelineToEdit')).toEqual(second);
  expect(wizard.props('isOpen')).toBe(true);
  wrapper.unmount();
});

const archivoPaises = () => ({
  ...pipeline('c', 'Países por archivo'),
  entidadDestino: 'paises',
  conexion: { tipoFuente: 'archivo', formatoDatos: 'csv', separadorCsv: ',', csvConCabecera: true },
  mapeoEsquema: [{ columnaOrigen: 'nombre', campoDestino: 'nombre' }],
}) as ProcesoEtl;

it('un servicio de archivo no pide URL, cabeceras ni programación y detecta columnas de un ejemplo', async () => {
  request.mockResolvedValueOnce(archivoPaises());
  const wrapper = openWizard();
  await flushPromises();
  expect((wrapper.get('#etl-tipoFuente').element as HTMLSelectElement).value).toBe('archivo');
  expect(wrapper.find('#etl-urlEndpoint').exists()).toBe(false);
  expect(wrapper.find('#etl-metodoHttp').exists()).toBe(false);
  expect(wrapper.text()).not.toContain('Cabeceras HTTP');

  const input = wrapper.get('#etl-archivoMuestra');
  Object.defineProperty(input.element, 'files', { value: [new File(['nombre,codigoIso\nArgentina,AR\n'], 'paises.csv')] });
  await input.trigger('change');
  await flushPromises();
  expect(wrapper.get('[role=status]').text()).toContain('nombre, codigoIso');

  await wrapper.findAll('button').find(b => b.text().includes('Paso 4'))!.trigger('click');
  expect(wrapper.text()).toContain('Sin programación');
  await wrapper.findAll('button').find(b => b.text() === 'Guardar Cambios')!.trigger('click');
  const [[payload]] = wrapper.emitted('save') as [[ProcesoEtl]];
  expect(payload.conexion).toEqual({ tipoFuente: 'archivo', formatoDatos: 'csv', separadorCsv: ',', csvConCabecera: true });
  expect(payload.configuracionProgramacion?.expresionCron).toBe('');
  wrapper.unmount();
});

it('pasar un servicio HTTP a archivo descarta la URL, el proveedor y la programación', async () => {
  const detail = pipeline('a', 'Detalle A');
  detail.configuracionProgramacion!.expresionCron = '0 4 * * *';
  request.mockResolvedValueOnce(detail);
  const wrapper = openWizard();
  await flushPromises();
  await wrapper.get('#etl-tipoFuente').setValue('archivo');
  await wrapper.findAll('button').find(b => b.text().includes('Paso 4'))!.trigger('click');
  await wrapper.findAll('button').find(b => b.text() === 'Guardar Cambios')!.trigger('click');
  const [[payload]] = wrapper.emitted('save') as [[ProcesoEtl]];
  expect(payload.conexion).not.toHaveProperty('urlEndpoint');
  expect(payload.conexion).not.toHaveProperty('headers');
  expect(payload.configuracionProgramacion?.expresionCron).toBe('');
  wrapper.unmount();
});
