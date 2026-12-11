<script setup lang="ts">
import { usePreferredReducedMotion } from "@vueuse/core";
import type { EntradaIndice } from "../utils/presentacionTurismo";

/** Índice de la ficha: columna lateral en escritorio y fila de chips desplazable en móvil. */
const props = defineProps<{ entradas: EntradaIndice[]; activa?: string | null }>();

const lista = ref<HTMLUListElement | null>(null);
const movimientoReducido = usePreferredReducedMotion();
/** En móvil la fila de chips se desplaza sola para que el activo quede a la vista. */
watch(() => props.activa, (id) => {
  const chip = id ? lista.value?.querySelector<HTMLElement>(`a[href="#${CSS.escape(id)}"]`) : null;
  if (!lista.value || !chip || lista.value.scrollWidth <= lista.value.clientWidth) return;
  // `block: "nearest"`: la fila está fija arriba, así que solo se desplaza en horizontal.
  chip.scrollIntoView({ inline: "center", block: "nearest", behavior: movimientoReducido.value === "reduce" ? "auto" : "smooth" });
});
</script>

<template>
  <nav aria-label="Secciones del destino">
    <ul ref="lista" class="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:pb-0">
      <li v-for="entrada in entradas" :key="entrada.id" class="shrink-0">
        <UButton
          :to="`#${entrada.id}`"
          :aria-current="activa === entrada.id ? 'location' : undefined"
          :icon="entrada.icono"
          color="neutral"
          :variant="activa === entrada.id ? 'soft' : 'ghost'"
          size="sm"
          class="whitespace-nowrap rounded-full border px-3 font-medium lg:justify-start lg:rounded-lg lg:border-transparent"
          :class="activa === entrada.id ? 'border-primary/40 bg-primary/10 font-semibold text-primary' : 'border-border-subtle text-text-muted'"
          :label="entrada.titulo"
        />
      </li>
    </ul>
  </nav>
</template>
