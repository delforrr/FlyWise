<script setup lang="ts">
import LeyendaNiveles from "./LeyendaNiveles.vue";
</script>

<template>
  <UCollapsible default-open :unmount-on-hide="false" class="group w-80">
    <UButton
      color="neutral"
      variant="outline"
      trailing-icon="i-lucide-chevron-down"
      label="Leyenda"
      aria-label="Mostrar u ocultar la leyenda de colores"
      :ui="{
        trailingIcon: 'group-data-[state=open]:rotate-180 motion-safe:transition-transform text-text-muted',
        base: 'justify-between w-full text-sm font-semibold',
      }"
      block
      class="px-3.5 py-2.5 rounded-xl bg-surface-card/95 border-border-subtle shadow-xs hover:border-primary/50"
    />

    <template #content>
      <div class="mt-2 w-full p-3.5 rounded-xl border border-border-subtle bg-surface-card/95 backdrop-blur-md shadow-md">
        <LeyendaNiveles />
      </div>
    </template>
  </UCollapsible>
</template>
