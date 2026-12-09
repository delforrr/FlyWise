<script setup lang="ts">
import { nombreMes } from "~/shared/utils/mesObservado";
import { computed } from "vue";
import { formatearCantidad } from "~/shared/utils/formato";
import type { ContextoRuta } from "../../types/map";

const props = defineProps<{ actividad: NonNullable<ContextoRuta["actividad"]> }>();
const porDia = computed(() => new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 }).format(props.actividad.promedioDiario));
const mayor = computed(() => Math.max(...props.actividad.operadores.map(o => o.despegues), 1));
</script>

<template>
  <div class="space-y-3">
    <dl class="grid grid-cols-2 gap-2">
      <div class="rounded-xl border border-border-subtle/60 bg-surface-base/60 p-3">
        <dt class="text-2xs text-text-muted">Despegues del tramo</dt>
        <dd class="text-2xl font-bold tabular-nums text-primary">{{ formatearCantidad(actividad.despegues) }}</dd>
      </div>
      <div class="rounded-xl border border-border-subtle/60 bg-surface-base/60 p-3">
        <dt class="text-2xs text-text-muted">Despegues por día</dt>
        <dd class="text-2xl font-bold tabular-nums text-primary">{{ porDia }}</dd>
      </div>
    </dl>
    <ul v-if="actividad.operadores.length" class="space-y-2" aria-label="Operadores del tramo">
      <li v-for="operador in actividad.operadores" :key="operador.nombre" class="space-y-1 text-xs">
        <div class="flex items-baseline justify-between gap-3">
          <span class="truncate text-text-main" :title="operador.nombre">{{ operador.nombre }}</span>
          <span class="tabular-nums text-text-muted">{{ formatearCantidad(operador.despegues) }}</span>
        </div>
        <UProgress :model-value="operador.despegues" :max="mayor" size="xs" aria-hidden="true" />
      </li>
    </ul>
    <p class="text-2xs text-text-dim">Fuente: ANAC, {{ nombreMes(actividad.periodo).toLowerCase() }}</p>
  </div>
</template>
