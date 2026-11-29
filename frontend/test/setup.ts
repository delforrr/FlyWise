import { vi, beforeEach } from 'vitest';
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
