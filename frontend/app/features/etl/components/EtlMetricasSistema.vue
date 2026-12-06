<script setup lang="ts">
import type { EstadisticasSistema } from "../types/monitoreo";

defineProps<{ estadisticas: EstadisticasSistema | null; cargando: boolean; error: string | null }>();

const TOTALES = [
  { clave: "vuelos", etiqueta: "Vuelos" },
  { clave: "rutas", etiqueta: "Rutas" },
  { clave: "rutasConMetricaOtp", etiqueta: "Rutas con métrica OTP" },
  { clave: "metricasRuta", etiqueta: "Métricas de ruta" },
  { clave: "aeropuertos", etiqueta: "Aeropuertos" },
  { clave: "aerolineas", etiqueta: "Aerolíneas" },
] as const;

const numero = (valor: number) => valor.toLocaleString("es-AR");
const fecha = (valor: string | null) => (valor ? valor.replace("T", " ").slice(0, 16) : "—");
</script>

<template>
  <section class="space-y-4" aria-labelledby="metricas-titulo">
    <h2 id="metricas-titulo" class="text-lg font-semibold">Métricas del sistema</h2>
    <UAlert v-if="error" color="error" variant="subtle" title="No se pudieron cargar las métricas" :description="error" />
    <UProgress v-else-if="cargando && !estadisticas" :model-value="null" size="xs" aria-label="Cargando métricas" />
    <template v-if="estadisticas">
      <dl class="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <UCard v-for="total in TOTALES" :key="total.clave" variant="subtle" :ui="{ body: 'p-4 sm:p-4' }">
          <dt class="text-sm text-text-muted">{{ total.etiqueta }}</dt>
          <dd class="mt-1 text-xl font-semibold tabular-nums">{{ numero(estadisticas.totales[total.clave]) }}</dd>
        </UCard>
      </dl>

      <UCard variant="subtle" :ui="{ body: 'p-0 sm:p-0 overflow-x-auto' }">
        <table class="w-full text-sm">
          <caption class="px-4 pt-4 text-left font-medium">Aporte por fuente</caption>
          <thead class="text-left text-text-muted">
            <tr>
              <th scope="col" class="px-4 py-2 font-normal">Fuente</th>
              <th scope="col" class="px-4 py-2 text-right font-normal">Registros</th>
              <th scope="col" class="px-4 py-2 font-normal">Último período</th>
              <th scope="col" class="px-4 py-2 font-normal">Última publicación</th>
              <th scope="col" class="px-4 py-2 font-normal">Última ejecución</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="fuente in estadisticas.fuentes" :key="fuente.proveedor" class="border-t border-border-subtle">
              <th scope="row" class="px-4 py-2 text-left font-medium">{{ fuente.proveedor }}</th>
              <td class="px-4 py-2 text-right tabular-nums">{{ numero(fuente.registros) }}</td>
              <td class="px-4 py-2">{{ fuente.ultimoPeriodo ?? "—" }}</td>
              <td class="px-4 py-2 tabular-nums">{{ fecha(fuente.ultimaPublicacion) }}</td>
              <td class="px-4 py-2">
                <UBadge
                  v-if="fuente.ultimaEjecucion"
                  :color="fuente.ultimaEjecucion.estado === 'failed' ? 'error' : fuente.ultimaEjecucion.estado === 'completed' ? 'success' : 'info'"
                  variant="subtle"
                  size="sm"
                  :label="fuente.ultimaEjecucion.estado"
                />
                <span v-else class="text-text-muted">Sin ejecuciones</span>
              </td>
            </tr>
          </tbody>
        </table>
      </UCard>

      <UCard variant="subtle" :ui="{ body: 'p-0 sm:p-0 overflow-x-auto' }">
        <table class="w-full text-sm">
          <caption class="px-4 pt-4 text-left font-medium">Latencia de la API por endpoint (ms, últimas 500 respuestas)</caption>
          <thead class="text-left text-text-muted">
            <tr>
              <th scope="col" class="px-4 py-2 font-normal">Endpoint</th>
              <th scope="col" class="px-4 py-2 text-right font-normal">p50</th>
              <th scope="col" class="px-4 py-2 text-right font-normal">p95</th>
              <th scope="col" class="px-4 py-2 text-right font-normal">Máx.</th>
              <th scope="col" class="px-4 py-2 text-right font-normal">Muestras</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="latencia in estadisticas.latencias" :key="latencia.endpoint" class="border-t border-border-subtle">
              <th scope="row" class="px-4 py-2 text-left font-mono text-xs font-normal">{{ latencia.endpoint }}</th>
              <td class="px-4 py-2 text-right tabular-nums">{{ latencia.p50 }}</td>
              <td class="px-4 py-2 text-right tabular-nums" :class="latencia.p95 > 150 ? 'text-warning font-semibold' : ''">{{ latencia.p95 }}</td>
              <td class="px-4 py-2 text-right tabular-nums">{{ latencia.max }}</td>
              <td class="px-4 py-2 text-right tabular-nums">{{ latencia.muestras }}</td>
            </tr>
          </tbody>
        </table>
        <UEmpty v-if="!estadisticas.latencias.length" variant="naked" title="Todavía no hay muestras de latencia." />
      </UCard>
    </template>
  </section>
</template>
