import { onMounted, shallowRef, type Ref } from 'vue';
import { useIntersectionObserver, usePreferredReducedMotion } from '@vueuse/core';

/**
 * Marca un elemento como oculto mientras esté debajo de la pantalla y lo revela al entrar,
 * una sola vez. El HTML del servidor llega visible (sin JavaScript se ve todo) y lo que ya
 * está en pantalla al montarse no se oculta, para no parpadear.
 */
export function useRevelar(elemento: Readonly<Ref<HTMLElement | null>>) {
  const oculto = shallowRef(false);
  const movimientoReducido = usePreferredReducedMotion();
  const { resume, stop } = useIntersectionObserver(
    elemento,
    ([entrada]) => {
      if (!entrada?.isIntersecting) return;
      oculto.value = false;
      stop();
    },
    { rootMargin: '0px 0px -12% 0px', immediate: false },
  );

  onMounted(() => {
    const el = elemento.value;
    if (!el || movimientoReducido.value === 'reduce') return;
    if (el.getBoundingClientRect().top < window.innerHeight) return;
    oculto.value = true;
    resume();
  });

  return oculto;
}
