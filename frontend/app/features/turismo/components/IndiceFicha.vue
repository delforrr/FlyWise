<script setup lang="ts">
import type { EntradaIndice } from "../utils/presentacionTurismo";

/** Índice de la ficha: columna lateral en escritorio y fila de chips desplazable en móvil. */
defineProps<{ entradas: EntradaIndice[]; activa?: string | null }>();
</script>

<template>
  <nav aria-label="Secciones del destino">
    <ul class="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:pb-0">
      <li v-for="entrada in entradas" :key="entrada.id" class="shrink-0">
        <a
          :href="`#${entrada.id}`"
          :aria-current="activa === entrada.id ? 'location' : undefined"
          class="flex items-center gap-2 whitespace-nowrap rounded-full border border-border-subtle px-3 py-1.5 text-xs font-medium text-text-muted transition-colors hover:text-text-main hover:bg-surface-accent focus-visible:outline-2 focus-visible:outline-primary lg:rounded-lg lg:border-transparent lg:px-2.5 lg:text-sm aria-[current=location]:text-primary aria-[current=location]:bg-primary/10"
        >
          <UIcon :name="entrada.icono" class="size-4 shrink-0" aria-hidden="true" />
          {{ entrada.titulo }}
        </a>
      </li>
    </ul>
  </nav>
</template>
