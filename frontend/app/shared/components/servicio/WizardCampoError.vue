<script setup lang="ts">
defineProps<{ mensaje: string }>();
</script>

<template>
  <p v-if="mensaje" class="mt-1 flex items-center gap-1 font-sans text-2xs font-medium text-rose-500">
    <UIcon name="i-lucide-alert-circle" class="h-3.5 w-3.5 shrink-0" />
    {{ mensaje }}
  </p>
</template>
