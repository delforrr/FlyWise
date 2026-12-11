<script setup lang="ts" generic="T">
/**
 * Mosaico de las destacadas: la primera ocupa 2×2, la cuarta 2×1 y el resto 1×1. Con 12
 * ciudades llena 4 filas exactas en escritorio (4 columnas) y 8 en tableta (2 columnas).
 * El slot recibe si la celda es grande para ajustar su tipografía; lo usa también el esqueleto.
 */
defineProps<{ items: T[]; clave: (item: T, indice: number) => string | number; etiqueta: string }>();

function celda(indice: number) {
  if (indice === 0) return "h-80 sm:col-span-2 sm:row-span-2 sm:h-auto";
  if (indice === 3) return "h-44 sm:col-span-2 sm:h-auto";
  return "h-44 sm:h-auto";
}
</script>

<template>
  <ul
    class="mosaico grid grid-cols-1 gap-3 sm:auto-rows-[11rem] sm:grid-cols-2 lg:auto-rows-[12rem] lg:grid-cols-4"
    :aria-label="etiqueta"
  >
    <li
      v-for="(item, indice) in items"
      :key="clave(item, indice)"
      class="mosaico__celda"
      :class="celda(indice)"
      :style="{ '--orden': indice }"
    >
      <slot :item="item" :indice="indice" :grande="indice === 0" />
    </li>
  </ul>
</template>

<style scoped>
/* Una sola entrada orquestada: las celdas aparecen en cascada, la primera antes. */
@media (prefers-reduced-motion: no-preference) {
  .mosaico__celda {
    animation: mosaico-entrada 520ms cubic-bezier(0.2, 0.7, 0.2, 1) both;
    animation-delay: calc(var(--orden) * 45ms);
  }
}
@keyframes mosaico-entrada {
  from {
    opacity: 0;
    transform: translateY(8px) scale(0.985);
  }
}
</style>
