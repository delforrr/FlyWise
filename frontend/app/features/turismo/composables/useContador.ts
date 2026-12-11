import { computed, toValue, type MaybeRefOrGetter, type Ref } from 'vue';
import { TransitionPresets, usePreferredReducedMotion, useTransition } from '@vueuse/core';
import { useRevelar } from './useRevelar';

const DURACION_MS = 700;

/**
 * Número que sube desde 0 cuando `elemento` entra en pantalla y que después se mueve hasta
 * `objetivo` cada vez que este cambia. El HTML del servidor trae el valor final, y lo que
 * ya se ve al montarse no vuelve a 0 (ver `useRevelar`), así no hay parpadeo al hidratar.
 * Sin `elemento`, o con «reducir movimiento», muestra el valor final de una vez.
 */
export function useContador(objetivo: MaybeRefOrGetter<number>, elemento?: Readonly<Ref<HTMLElement | null>>) {
  const movimientoReducido = usePreferredReducedMotion();
  const esperando = elemento ? useRevelar(elemento) : computed(() => false);
  const animado = useTransition(
    () => (esperando.value ? 0 : toValue(objetivo)),
    {
      duration: DURACION_MS,
      easing: TransitionPresets.easeOutCubic,
      // Mientras espera, la salida es 0 sin animar; al revelarse, sube desde ahí.
      disabled: computed(() => esperando.value || movimientoReducido.value === 'reduce'),
    },
  );
  return computed(() => Math.round(animado.value));
}
