<script setup lang="ts">
import CalendarioMeses from "~/shared/components/ui/CalendarioMeses.vue";
import { nombreMes } from "~/shared/utils/mesObservado";

/** Primer año con operaciones históricas de BTS (On-Time desde octubre de 1987). */
const PRIMER_ANIO = 1987;

/** Mes UTC de las operaciones a consultar, con el mismo calendario que el mapa. No admite meses futuros. */
const periodo = defineModel<string>({ required: true });

const mesActual = new Date().toISOString().slice(0, 7);
const anioActual = Number(mesActual.slice(0, 4));
const abierto = ref(false);
const etiqueta = computed(() => (periodo.value ? nombreMes(periodo.value) : "Elegí un mes"));

function elegir(mes: string) {
  periodo.value = mes;
  abierto.value = false;
}
</script>

<template>
  <UPopover v-model:open="abierto" :content="{ side: 'bottom', align: 'start', sideOffset: 6 }">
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
    <template #content>
      <section class="w-72 max-w-[calc(100vw-2rem)] p-3" aria-label="Elegir mes UTC">
        <CalendarioMeses
          :model-value="periodo"
          :min-anio="PRIMER_ANIO"
          :max-anio="anioActual"
          :habilitado="(mes) => mes <= mesActual"
          :describir="(mes, disponible) => (disponible ? '' : 'todavía no comenzó')"
          @update:model-value="elegir"
        />
      </section>
    </template>
  </UPopover>
</template>
