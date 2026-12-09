<script setup lang="ts">
import { computed, ref } from "vue";
import { formatearCantidad } from "~/shared/utils/formato";
import type { EstadisticasSistema } from "../types/monitoreo";

const props = defineProps<{ estadisticas: EstadisticasSistema | null; cargando: boolean; error: string | null }>();
const emit = defineEmits<{ reintentar: [] }>();

const TOTALES = [
  { clave: "vuelos", etiqueta: "Vuelos" },
  { clave: "rutas", etiqueta: "Rutas" },
  { clave: "rutasConMetricaOtp", etiqueta: "Rutas con puntualidad" },
  { clave: "metricasRuta", etiqueta: "Datos de puntualidad" },
  { clave: "aeropuertos", etiqueta: "Aeropuertos" },
  { clave: "aerolineas", etiqueta: "Aerolíneas" },
] as const;

const numero = formatearCantidad;

/** Primero las consultas más usadas; el resto aparece al pedirlo. */
const PRINCIPALES = 5;
const todas = ref(false);
const visibles = computed(() => {
  const ordenadas = [...(props.estadisticas?.latencias ?? [])].sort((a, b) => b.muestras - a.muestras);
  return todas.value ? ordenadas : ordenadas.slice(0, PRINCIPALES);
});
</script>

<template>
  <section class="space-y-4" aria-labelledby="metricas-titulo">
    <h2 id="metricas-titulo" class="text-lg font-semibold">Datos disponibles</h2>
    <UAlert
      v-if="error" color="error" variant="subtle" title="No se pudieron cargar las métricas" :description="error"
      :actions="[{ label: 'Reintentar', color: 'neutral', variant: 'outline', onClick: () => emit('reintentar') }]" />
    <UProgress v-else-if="cargando && !estadisticas" :model-value="null" size="xs" aria-label="Cargando métricas" />
    <template v-if="estadisticas">
      <dl class="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <UCard v-for="total in TOTALES" :key="total.clave" variant="subtle" :ui="{ body: 'p-4 sm:p-4' }">
          <dt class="text-sm text-text-muted">{{ total.etiqueta }}</dt>
          <dd class="mt-1 text-xl font-semibold tabular-nums">{{ numero(estadisticas.totales[total.clave]) }}</dd>
        </UCard>
      </dl>

      <UAccordion :items="[{ label: 'Detalle técnico: velocidad de respuesta', value: 'latencias' }]">
        <template #body>
      <UCard variant="subtle" :ui="{ body: 'p-0 sm:p-0 overflow-x-auto' }">
        <table class="w-full text-sm">
          <caption class="px-4 pt-4 text-left font-medium">Tiempo de respuesta por consulta (milisegundos)</caption>
          <thead class="text-left text-text-muted">
            <tr>
              <th scope="col" class="px-4 py-2 font-normal">Consulta</th>
              <th scope="col" class="px-4 py-2 text-right font-normal">Habitual</th>
              <th scope="col" class="px-4 py-2 text-right font-normal">Lenta</th>
              <th scope="col" class="px-4 py-2 text-right font-normal">Máxima</th>
              <th scope="col" class="px-4 py-2 text-right font-normal">Medidas</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="latencia in visibles" :key="latencia.endpoint" class="border-t border-border-subtle">
              <th scope="row" class="px-4 py-2 text-left font-mono text-xs font-normal">{{ latencia.endpoint }}</th>
              <td class="px-4 py-2 text-right tabular-nums">{{ latencia.p50 }}</td>
              <td class="px-4 py-2 text-right tabular-nums" :class="latencia.p95 > 150 ? 'text-warning font-semibold' : ''">{{ latencia.p95 }}</td>
              <td class="px-4 py-2 text-right tabular-nums">{{ latencia.max }}</td>
              <td class="px-4 py-2 text-right tabular-nums">{{ latencia.muestras }}</td>
            </tr>
          </tbody>
        </table>
        <UButton
          v-if="estadisticas.latencias.length > PRINCIPALES" color="neutral" variant="ghost" block
          :label="todas ? 'Mostrar menos' : `Mostrar más (${estadisticas.latencias.length - PRINCIPALES})`" @click="todas = !todas" />
        <UEmpty v-if="!estadisticas.latencias.length" variant="naked" title="Todavía no hay mediciones." />
      </UCard>
        </template>
      </UAccordion>
    </template>
  </section>
</template>
