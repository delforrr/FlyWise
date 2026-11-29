<script setup lang="ts">
import SelectorMesPopover from "~/shared/components/ui/SelectorMesPopover.vue";
import { nombreMes } from "~/shared/utils/mesObservado";
import type { Periodo } from "~/shared/types/periodo";

/** Primer año con operaciones históricas de BTS (On-Time desde octubre de 1987). */
const PRIMER_ANIO = 1987;

/** Mes UTC de las operaciones a consultar, con el mismo calendario que el mapa. No admite meses futuros. */
const periodo = defineModel<Periodo>({ required: true });

const mesActual = new Date().toISOString().slice(0, 7);
const anioActual = Number(mesActual.slice(0, 4));
const etiqueta = computed(() => (periodo.value ? nombreMes(periodo.value) : "Elegí un mes"));
</script>

<template>
  <SelectorMesPopover
    v-model="periodo"
    :min-anio="PRIMER_ANIO"
    :max-anio="anioActual"
    :habilitado="(mes) => mes <= mesActual"
    :describir="(mes, disponible) => (disponible ? '' : 'todavía no comenzó')"
    etiqueta="Elegir mes UTC"
  >
    <UButton
      color="neutral"
      variant="outline"
      icon="i-lucide-calendar-days"
      trailing-icon="i-lucide-chevron-down"
      block
      class="justify-between font-normal"
      :ui="{ trailingIcon: 'ms-auto text-text-muted' }"
      :aria-label="`Mes UTC: ${etiqueta}`"
      :label="etiqueta"
    />
  </SelectorMesPopover>
</template>
