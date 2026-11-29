import { computed, ref } from 'vue';

/**
 * Página de un listado que vuelve a 1 cuando cambia el filtro que la produjo, sin un `watch`
 * que la reinicie: la página elegida se guarda junto con la clave del filtro vigente. Con
 * `maximo`, además se acota al total de páginas disponibles.
 */
export function usePaginaPorFiltro(filtro: () => unknown, maximo?: () => number) {
  const clave = computed(() => JSON.stringify(filtro()));
  const elegida = ref({ clave: clave.value, numero: 1 });
  return computed({
    get: () => (elegida.value.clave === clave.value ? Math.min(elegida.value.numero, maximo?.() ?? Infinity) : 1),
    set: (numero: number) => { elegida.value = { clave: clave.value, numero }; },
  });
}
