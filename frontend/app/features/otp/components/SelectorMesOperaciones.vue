<script setup lang="ts">
import type { Periodo } from "~/shared/types/periodo";

/** Mes UTC de las operaciones a consultar (selector nativo de mes). No admite meses futuros. */
const periodo = defineModel<Periodo>({ required: true });

const mesActual = new Date().toISOString().slice(0, 7);
</script>

<template>
  <UInput
    v-model="periodo"
    type="month"
    icon="i-lucide-calendar-days"
    min="1987-10"
    :max="mesActual"
    class="w-full"
    aria-label="Mes UTC"
  />
</template>
