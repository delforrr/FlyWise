<script setup lang="ts">
/** Contenedor destacado de un campo de búsqueda: mismo estilo que el selector de mes. */
defineProps<{ etiqueta: string; icono: string }>();
</script>

<template>
  <div
    class="relative flex items-center gap-3 rounded-2xl border border-primary/40 bg-linear-to-r from-secondary/15 via-primary/10 to-transparent p-3 shadow-lg shadow-primary/10 transition focus-within:border-primary focus-within:shadow-primary/25"
  >
    <span class="flex size-11 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-secondary to-primary text-white shadow-md">
      <UIcon :name="icono" class="size-5" aria-hidden="true" />
    </span>
    <div class="min-w-0 flex-1">
      <span class="block text-[11px] font-semibold uppercase tracking-wider text-text-muted">{{ etiqueta }}</span>
      <slot />
    </div>
  </div>
</template>
