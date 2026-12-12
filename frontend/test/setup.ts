import { vi, beforeEach } from 'vitest';
import { config } from '@vue/test-utils';
import * as vue from 'vue';

// Los composables se ejecutan fuera de Nuxt: se exponen en globalThis los autoimports que esperan.
const globals = globalThis as unknown as Record<string, unknown>;
const definirSiFalta = (nombre: string, valor: unknown) => {
  if (typeof globals[nombre] === 'undefined') globals[nombre] = valor;
};

for (const [key, value] of Object.entries(vue)) definirSiFalta(key, value);

// Fuera de un componente los hooks de ciclo de vida no aplican; se ignoran en lugar de advertir.
globals.onMounted = (fn: () => void) => {
  if (vue.getCurrentInstance()) vue.onMounted(fn);
};
globals.onUnmounted = (fn: () => void) => {
  if (vue.getCurrentInstance()) vue.onUnmounted(fn);
};

const stateStore = new Map<string, vue.Ref<unknown>>();
globalThis.__clearStateStore = () => stateStore.clear();
beforeEach(() => {
  stateStore.clear();
});

definirSiFalta('useState', (key: string, init?: () => unknown) => {
  if (!stateStore.has(key)) stateStore.set(key, vue.ref(init ? init() : undefined));
  return stateStore.get(key);
});
// `useAsyncData` de Nuxt: en las pruebas de unidad se emula lo justo para que composables y
// páginas funcionen sin contexto Nuxt (estado, error, reintento y cancelación al cambiar la
// clave). Las pruebas de test/nuxt usan la implementación real.
definirSiFalta('useAsyncData', (clave: unknown, handler: (app: unknown, contexto: { signal: AbortSignal }) => Promise<unknown>, opciones: { default?: () => unknown } = {}) => {
  const data = vue.ref<unknown>(opciones.default ? opciones.default() : undefined);
  const status = vue.ref<'pending' | 'success' | 'error'>('pending');
  const error = vue.ref<unknown>();
  let actual: AbortController | undefined;

  async function ejecutar() {
    actual?.abort();
    actual = new AbortController();
    const signal = actual.signal;
    status.value = 'pending';
    error.value = undefined;
    try {
      const resultado = await handler({}, { signal });
      if (signal.aborted) return;
      data.value = resultado;
      status.value = 'success';
    } catch (causa) {
      if (signal.aborted) return;
      error.value = causa;
      status.value = 'error';
    }
  }

  void ejecutar();
  if (vue.isRef(clave) || typeof clave === 'function') {
    vue.watch(() => (typeof clave === 'function' ? (clave as () => unknown)() : clave.value), ejecutar);
  }
  return { data, status, error, pending: vue.computed(() => status.value === 'pending'), refresh: ejecutar };
});
definirSiFalta('navigateTo', vi.fn().mockResolvedValue(true));
definirSiFalta('useToast', () => ({ add: vi.fn(), remove: vi.fn(), clear: vi.fn() }));
definirSiFalta('useColorMode', () => vue.ref('dark'));
definirSiFalta('defineShortcuts', vi.fn());

let nuxtApp = {};
beforeEach(() => { nuxtApp = {}; });
vi.stubGlobal('useNuxtApp', () => nuxtApp);
// HTTP boundary for composables outside Nuxt; suites can replace $fetch per scenario.
vi.stubGlobal('useCookie', () => vue.ref<string | null>(null));
vi.stubGlobal('$fetch', vi.fn().mockResolvedValue([]));

// @nuxt/image solo existe en la app real: en las pruebas de componentes se representa con
// un <img> que conserva atributos, clases y eventos (carga, error, ref).
const NuxtImg = vue.defineComponent({
  inheritAttrs: false,
  props: { src: { type: String, default: undefined } },
  emits: ['load', 'error'],
  setup(props, { attrs, emit }) {
    return () => vue.h('img', {
      ...attrs,
      src: props.src,
      onLoad: () => emit('load'),
      onError: () => emit('error'),
    });
  },
});
config.global.stubs = { ...config.global.stubs, NuxtImg };
