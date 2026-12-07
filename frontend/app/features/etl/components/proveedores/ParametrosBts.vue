<script setup lang="ts">
import CampoPeriodo from "./CampoPeriodo.vue";

export interface ParametrosBts {
  periodo: string;
}

const parametros = defineModel<ParametrosBts>({ required: true });
defineProps<{ errores: Record<string, string> }>();
</script>

<template>
  <CampoPeriodo v-model="parametros.periodo" :error="errores.periodo" />
</template>
