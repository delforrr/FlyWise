import { onMounted, onUnmounted, shallowRef, toValue, watch, type MaybeRefOrGetter } from 'vue';

const DURACION_MS = 700;

/** Desaceleración: el número llega rápido cerca del final y se asienta. */
const suavizar = (t: number) => 1 - (1 - t) ** 3;

/**
 * Número que sube hasta `objetivo` al montarse y al cambiar. Con «reducir movimiento»
 * (o sin `requestAnimationFrame`, como en SSR) muestra el valor final de una vez.
 */
export function useContador(objetivo: MaybeRefOrGetter<number>) {
  const valor = shallowRef(toValue(objetivo));
  let cuadro = 0;

  const sinMovimiento = () =>
    typeof window === 'undefined'
    || typeof window.requestAnimationFrame !== 'function'
    || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

  const detener = () => {
    if (cuadro) cancelAnimationFrame(cuadro);
    cuadro = 0;
  };

  function animar(desde: number, hasta: number) {
    detener();
    if (sinMovimiento() || desde === hasta) {
      valor.value = hasta;
      return;
    }
    const inicio = performance.now();
    const paso = (ahora: number) => {
      const t = Math.min((ahora - inicio) / DURACION_MS, 1);
      valor.value = Math.round(desde + (hasta - desde) * suavizar(t));
      if (t < 1) cuadro = requestAnimationFrame(paso);
    };
    cuadro = requestAnimationFrame(paso);
  }

  onMounted(() => animar(0, toValue(objetivo)));
  watch(() => toValue(objetivo), (hasta) => animar(valor.value, hasta));
  onUnmounted(detener);

  return valor;
}
