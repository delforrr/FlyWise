<script setup lang="ts">
import { computed, ref } from "vue";
import { formatearCantidad, formatearTamano } from "~/shared/utils/formato";
import type { TableColumn } from "@nuxt/ui";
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

type Latencia = EstadisticasSistema["latencias"][number];
const derecha = { th: "text-right", td: "text-right tabular-nums" };
const columnas: TableColumn<Latencia>[] = [
  { accessorKey: "endpoint", header: "Consulta" },
  { accessorKey: "p50", header: "Habitual", meta: { class: derecha } },
  { accessorKey: "p95", header: "Lenta", meta: { class: derecha } },
  { accessorKey: "max", header: "Máxima", meta: { class: derecha } },
  { accessorKey: "muestras", header: "Medidas", meta: { class: derecha } },
];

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

      <UCard v-if="estadisticas.almacenamiento" variant="subtle" :ui="{ body: 'p-4 sm:p-4 space-y-3' }">
        <div class="flex items-baseline justify-between gap-2">
          <h3 class="text-sm font-medium">Espacio en disco</h3>
          <p class="text-xl font-semibold tabular-nums">{{ formatearTamano(estadisticas.almacenamiento.baseBytes) }}</p>
        </div>
        <ul class="space-y-1 text-sm" aria-label="Tablas que más ocupan">
          <li v-for="tabla in estadisticas.almacenamiento.tablas" :key="tabla.tabla" class="flex justify-between gap-2">
            <span class="font-mono text-xs">{{ tabla.tabla }}</span>
            <span class="tabular-nums text-text-muted">
              {{ formatearTamano(tabla.bytes) }} · ~{{ numero(tabla.filasEstimadas) }} filas
            </span>
          </li>
        </ul>
      </UCard>

      <UAccordion :items="[{ label: 'Detalle técnico: velocidad de respuesta', value: 'latencias' }]">
        <template #body>
      <UCard variant="subtle" :ui="{ body: 'p-0 sm:p-0 overflow-x-auto' }">
        <UTable :data="visibles" :columns="columnas" :ui="{ root: 'text-sm' }">
          <template #caption>Tiempo de respuesta por consulta (milisegundos)</template>
          <template #endpoint-cell="{ row }"><span class="font-mono text-xs">{{ row.original.endpoint }}</span></template>
          <template #p95-cell="{ row }">
            <span :class="row.original.p95 > 150 ? 'text-warning font-semibold' : ''">{{ row.original.p95 }}</span>
          </template>
        </UTable>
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
