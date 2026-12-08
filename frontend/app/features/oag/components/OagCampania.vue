<script setup lang="ts">
import { computed } from "vue";
import { formatearCantidad } from "~/shared/utils/formato";
import { nombreMes } from "~/shared/utils/mesObservado";
import type { CampaniaOag } from "../types/oag";

/** Cuánto lleva cubierto la carga mensual. */
const props = defineProps<{ campania: CampaniaOag }>();
const cifras = computed(() => {
  const { cargadas, objetivo, sinDatos, llamadasRestantes } = props.campania;
  return [
    { rotulo: "Rutas cargadas", valor: `${formatearCantidad(cargadas)} de ${formatearCantidad(objetivo)}` },
    { rotulo: "Sin datos", valor: formatearCantidad(sinDatos) },
    { rotulo: "Llamadas restantes", valor: llamadasRestantes === null ? "Sin límite" : formatearCantidad(llamadasRestantes) },
  ];
});
</script>

<template>
  <section class="space-y-2 rounded-lg border border-border-subtle p-3" aria-label="Carga mensual">
    <h3 class="text-sm font-semibold text-text-main">Carga mensual · {{ nombreMes(campania.periodo) }}</h3>
    <UProgress :model-value="Math.min(campania.cargadas, campania.objetivo)" :max="campania.objetivo" size="sm" aria-label="Rutas cargadas del mes" />
    <dl class="grid grid-cols-3 gap-2">
      <div v-for="cifra in cifras" :key="cifra.rotulo">
        <dt class="text-xs text-text-muted">{{ cifra.rotulo }}</dt>
        <dd class="text-sm font-semibold tabular-nums text-text-main">{{ cifra.valor }}</dd>
      </div>
    </dl>
    <p class="text-xs text-text-muted">
      {{ campania.quedaPorCargar
        ? "«Importar» abre una tanda de 30 minutos con lo que falta; las programadas siguen según Servicios."
        : "No queda nada por cargar este mes fuera de la reserva de llamadas." }}
    </p>
  </section>
</template>
