<script setup lang="ts">
import SelectorMes from "~/shared/components/fuente/SelectorMes.vue";
import type { Periodo } from "~/shared/types/periodo";

/** Mes UTC de las operaciones a consultar, hasta el mes en curso. */
const periodo = defineModel<Periodo>({ required: true });

const mesActual = new Date().toISOString().slice(0, 7);
</script>

<template>
  <SelectorMes v-model="periodo" :max="mesActual" :cantidad="120" label="Mes UTC" />
</template>
