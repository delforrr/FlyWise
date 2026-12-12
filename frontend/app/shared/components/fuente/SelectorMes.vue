<script setup lang="ts">
import { computed } from "vue";
import type { Periodo } from "../../types/periodo";
import { mesesHasta, ultimoMesCerrado } from "../../utils/meses";

/** Selector de mes sin `<input type="month">`, que Firefox y Safari muestran como texto libre. */
const props = defineProps<{ max?: Periodo; label: string; cantidad?: number }>();
const mes = defineModel<Periodo>({ required: true });
const items = computed(() => mesesHasta(props.max ?? ultimoMesCerrado(), props.cantidad));
</script>

<template>
  <USelect v-model="mes" :items="items" :aria-label="label" placeholder="Elegí un mes" class="w-full" />
</template>
