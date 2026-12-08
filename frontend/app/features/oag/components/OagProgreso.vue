<script setup lang="ts">
import { computed } from "vue";
import { formatearCantidad } from "~/shared/utils/formato";
import type { ProgresoOag } from "../types/oag";
import { presentarEstadoTramo, resumenEstados, textoDuracion, textoPaginas } from "../utils/presentacionProgreso";

/** Avance de la última carga: estado por tramo, filas por aerolínea y tiempo restante. */
const props = defineProps<{ vista: ProgresoOag; enCurso: boolean }>();

const MAXIMO_AEROLINEAS = 12;
const progreso = computed(() => props.vista.progreso);
const resumen = computed(() => resumenEstados(progreso.value?.tramos ?? []));
const aerolineas = computed(() => props.vista.aerolineas.slice(0, MAXIMO_AEROLINEAS));
</script>

<template>
  <section class="space-y-4" aria-labelledby="progreso-oag-titulo">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h3 id="progreso-oag-titulo" class="text-sm font-semibold text-text-main">
        Carga de {{ vista.carga?.periodo ?? "—" }}
        <UIcon v-if="enCurso" name="i-lucide-loader-circle" class="ml-1 animate-spin align-middle" aria-label="En curso" />
      </h3>
      <p v-if="progreso" class="text-sm text-text-muted">
        {{ formatearCantidad(progreso.paginas) }} páginas · {{ formatearCantidad(progreso.filas) }} vuelos · {{ formatearCantidad(progreso.descartadas) }} descartados
        <template v-if="progreso.repeticiones"> · {{ progreso.repeticiones }} reintentos por límite de OAG</template>
      </p>
    </div>

    <UAlert
      v-if="vista.estimacion"
      :color="vista.estimacion.cortaPorCuota ? 'warning' : 'info'"
      variant="subtle"
      icon="i-lucide-timer"
      data-testid="estimacion-oag"
      :title="`Termina en ${textoDuracion(vista.estimacion.etaMs)}`"
      :description="vista.estimacion.cortaPorCuota
        ? `Faltan ${formatearCantidad(vista.estimacion.paginasRestantes)} páginas, pero la cuota alcanza para ${formatearCantidad(vista.estimacion.llamadas)}: el resto quedará sin cuota.`
        : `Faltan ${formatearCantidad(vista.estimacion.paginasRestantes)} páginas (estimadas con el promedio de los tramos leídos).`"
    />

    <UEmpty v-if="!progreso" variant="naked" icon="i-lucide-route" title="Sin avance por tramo" description="Aparece al iniciar una carga mensual." />
    <template v-else>
      <div class="flex flex-wrap gap-2" aria-label="Tramos por estado">
        <UBadge v-for="item in resumen" :key="item.estado" :color="item.color" variant="subtle" :label="`${item.etiqueta}: ${item.cantidad}`" />
      </div>

      <div class="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <ul class="max-h-96 divide-y divide-border-subtle overflow-y-auto text-sm" aria-label="Tramos de la carga">
          <li v-for="tramo in progreso.tramos" :key="`${tramo.origenId}-${tramo.destinoId}`" class="flex flex-wrap items-center justify-between gap-2 py-2" data-testid="tramo-oag">
            <span class="font-mono font-semibold">{{ tramo.origenCodigo }} → {{ tramo.destinoCodigo }}</span>
            <span class="flex items-center gap-2 text-text-muted">
              <span>{{ textoPaginas(tramo) }} · {{ formatearCantidad(tramo.filas) }} vuelos</span>
              <UBadge :color="presentarEstadoTramo(tramo.estado).color" variant="subtle" size="sm" :label="presentarEstadoTramo(tramo.estado).etiqueta" />
            </span>
          </li>
        </ul>

        <div>
          <h4 class="mb-2 text-xs font-semibold text-text-muted">Vuelos por aerolínea</h4>
          <ul v-if="aerolineas.length" class="space-y-1 text-sm" aria-label="Vuelos por aerolínea">
            <li v-for="aerolinea in aerolineas" :key="aerolinea.codigo" class="flex justify-between gap-2">
              <span class="font-mono">{{ aerolinea.codigo }}</span>
              <span class="text-text-muted">
                {{ formatearCantidad(aerolinea.filas) }}
                <template v-if="aerolinea.descartadas"> · {{ formatearCantidad(aerolinea.descartadas) }} sin reconocer</template>
              </span>
            </li>
          </ul>
          <p v-else class="text-sm text-text-muted">Todavía no se leyeron vuelos.</p>
        </div>
      </div>
    </template>
  </section>
</template>
