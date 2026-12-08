<script setup lang="ts">
import { onBeforeUnmount, onMounted, onUpdated, ref } from "vue";

/**
 * Una línea de texto que, si no entra, se desplaza como un cartel de aeropuerto.
 * El texto completo queda siempre en el DOM; con movimiento reducido se muestra en varias líneas.
 */
const marco = ref<HTMLElement | null>(null);
const texto = ref<HTMLElement | null>(null);
const desborde = ref(0);
const PIXELES_POR_SEGUNDO = 40;

function medir() {
  desborde.value = marco.value && texto.value ? Math.max(0, texto.value.scrollWidth - marco.value.clientWidth) : 0;
}
let observador: ResizeObserver | undefined;
onMounted(() => {
  medir();
  if (typeof ResizeObserver === "undefined" || !marco.value) return;
  observador = new ResizeObserver(medir);
  observador.observe(marco.value);
});
onUpdated(medir);
onBeforeUnmount(() => observador?.disconnect());
</script>

<template>
  <p ref="marco" class="overflow-hidden whitespace-nowrap motion-reduce:whitespace-normal">
    <span
      ref="texto"
      class="inline-block"
      :class="{ cartel: desborde }"
      :style="desborde ? { '--desborde': `-${desborde}px`, animationDuration: `${desborde / PIXELES_POR_SEGUNDO + 4}s` } : undefined"
    >
      <slot />
    </span>
  </p>
</template>

<style scoped>
.cartel {
  animation: desplazar linear infinite;
}
.cartel:hover {
  animation-play-state: paused;
}
@keyframes desplazar {
  0%, 15% { transform: translateX(0); }
  85%, 100% { transform: translateX(var(--desborde)); }
}
@media (prefers-reduced-motion: reduce) {
  .cartel { animation: none; }
}
</style>
