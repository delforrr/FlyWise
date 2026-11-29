<script setup lang="ts">
import { computed } from "vue";

const props = defineProps<{ pasoActual: number; esArchivo: boolean }>();
const emit = defineEmits<{ ir: [paso: number] }>();

const pasos = computed(() => [
  { num: 1, label: "Identidad" },
  { num: 2, label: props.esArchivo ? "Archivo" : "Endpoint & Conexión" },
  { num: 3, label: "Mapeo" },
  { num: 4, label: "Planificación" },
]);
</script>

<template>
  <div class="grid grid-cols-4 gap-2 border-b border-border-subtle pb-4">
    <button
      v-for="paso in pasos"
      :key="paso.num"
      type="button"
      class="cursor-pointer rounded-lg px-2 py-1.5 text-left transition-colors"
      :class="pasoActual === paso.num
        ? 'border-l-2 border-primary bg-primary/10 font-bold text-primary'
        : pasoActual > paso.num ? 'font-semibold text-text-main' : 'text-text-dim hover:text-text-muted'"
      @click="emit('ir', paso.num)"
    >
      <span class="block font-mono text-3xs uppercase">Paso {{ paso.num }}</span>
      <span class="block truncate text-xs">{{ paso.label }}</span>
    </button>
  </div>
</template>
