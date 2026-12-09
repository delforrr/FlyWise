import { onMounted, onUnmounted, shallowRef, toValue, watch, type MaybeRefOrGetter } from 'vue';

/**
 * Sección de la ficha que se está leyendo, para resaltarla en el índice. Cuenta como
 * activa la última que cruzó una franja cerca del tope de la ventana (bajo la cabecera).
 */
export function useSeccionActiva(ids: MaybeRefOrGetter<string[]>) {
  const activa = shallowRef<string | null>(null);
  let observador: IntersectionObserver | null = null;
  const visibles = new Set<string>();

  function elegir() {
    // La primera del orden del índice entre las que están en la franja.
    activa.value = toValue(ids).find((id) => visibles.has(id)) ?? activa.value;
  }

  function observar() {
    observador?.disconnect();
    visibles.clear();
    if (typeof IntersectionObserver === 'undefined') return;
    observador = new IntersectionObserver((entradas) => {
      for (const { target, isIntersecting } of entradas) {
        if (isIntersecting) visibles.add(target.id);
        else visibles.delete(target.id);
      }
      elegir();
    }, { rootMargin: '-20% 0px -65% 0px' });
    for (const id of toValue(ids)) {
      const seccion = document.getElementById(id);
      if (seccion) observador.observe(seccion);
    }
  }

  onMounted(observar);
  // Las secciones dependen de la respuesta: al cambiar se vuelven a observar tras pintarse.
  watch(() => toValue(ids).join('|'), () => requestAnimationFrame(observar));
  onUnmounted(() => observador?.disconnect());

  return activa;
}
