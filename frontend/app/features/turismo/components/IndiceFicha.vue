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
        <a
          :href="`#${entrada.id}`"
          :aria-current="activa === entrada.id ? 'location' : undefined"
          class="flex items-center gap-2 whitespace-nowrap rounded-full border border-border-subtle px-3 py-1.5 text-xs font-medium text-text-muted transition-colors duration-200 hover:text-text-main hover:bg-surface-accent focus-visible:outline-2 focus-visible:outline-primary lg:rounded-lg lg:border-transparent lg:px-2.5 lg:text-sm aria-[current=location]:border-primary/40 aria-[current=location]:bg-primary/10 aria-[current=location]:font-semibold aria-[current=location]:text-primary"
        >
          <UIcon :name="entrada.icono" class="size-4 shrink-0" aria-hidden="true" />
          {{ entrada.titulo }}
        </a>
      </li>
    </ul>
  </nav>
</template>
