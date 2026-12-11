import { onMounted, shallowRef, toValue, watch, type MaybeRefOrGetter } from 'vue';
import { useIntersectionObserver } from '@vueuse/core';

/**
 * Sección de la ficha que se está leyendo, para resaltarla en el índice. Cuenta como
 * activa la última que cruzó una franja cerca del tope de la ventana (bajo la cabecera).
 */
export function useSeccionActiva(ids: MaybeRefOrGetter<string[]>) {
  const activa = shallowRef<string | null>(null);
  const secciones = shallowRef<HTMLElement[]>([]);
  const visibles = new Set<string>();

  function elegir() {
    // La primera del orden del índice entre las que están en la franja.
    activa.value = toValue(ids).find((id) => visibles.has(id)) ?? activa.value;
  }

  useIntersectionObserver(
    secciones,
    (entradas) => {
      for (const { target, isIntersecting } of entradas) {
        if (isIntersecting) visibles.add(target.id);
        else visibles.delete(target.id);
      }
      elegir();
    },
    { rootMargin: '-20% 0px -65% 0px' },
  );

  /** Las secciones dependen de la respuesta: al cambiar, se vuelven a observar ya pintadas. */
  function recoger() {
    visibles.clear();
    secciones.value = toValue(ids)
      .map((id) => document.getElementById(id))
      .filter((seccion): seccion is HTMLElement => seccion !== null);
  }

  onMounted(recoger);
  // `flush: 'post'`: corre después de que el DOM se actualizó con las secciones nuevas.
  watch(() => toValue(ids).join('|'), recoger, { flush: 'post' });

  return activa;
}
