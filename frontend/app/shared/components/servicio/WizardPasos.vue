<script setup lang="ts">
export interface PasoWizard {
  num: number;
  label: string;
}

const props = defineProps<{ pasos: readonly PasoWizard[]; pasoActual: number }>();
const emit = defineEmits<{ ir: [paso: number] }>();

const items = computed(() => props.pasos.map((paso) => ({ value: paso.num, title: paso.label, description: `Paso ${paso.num}` })));
</script>

<template>
  <UStepper
    :model-value="pasoActual"
    :items="items"
    size="xs"
    class="border-b border-border-subtle pb-4"
    @update:model-value="(paso) => emit('ir', Number(paso))"
  />
</template>
