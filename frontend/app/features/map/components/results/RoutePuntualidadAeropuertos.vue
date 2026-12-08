<script setup lang="ts">
import { textoPuntualidad } from "~/shared/utils/presentacionIndicadores";
import { formatearCantidad } from "~/shared/utils/formato";
import type { ContextoRuta } from "../../types/map";

// Un solo color: estos porcentajes no son OTP-15 y no usan su semáforo.
defineProps<{ indicadores: ContextoRuta["indicadores"] }>();
</script>

<template>
  <ul class="space-y-2" aria-label="Puntualidad por aeropuerto">
    <li
      v-for="indicador in indicadores"
      :key="`${indicador.aeropuerto}/${indicador.hasta}`"
      class="space-y-2 rounded-xl border border-border-subtle/60 bg-surface-base/60 p-3"
    >
      <p class="flex items-baseline gap-2 text-xs">
        <span class="font-mono font-bold text-primary">{{ indicador.aeropuerto }}</span>
        <span class="truncate text-text-main">{{ indicador.nombre }}</span>
      </p>
      <dl class="grid grid-cols-2 gap-3">
        <div v-for="medida in [{ nombre: 'Llegadas puntuales', valor: indicador.puntualidadLlegada }, { nombre: 'Salidas puntuales', valor: indicador.puntualidadSalida }]" :key="medida.nombre" class="space-y-1">
          <dt class="text-2xs text-text-muted">{{ medida.nombre }}</dt>
          <dd class="text-2xl font-bold tabular-nums text-text-main">{{ textoPuntualidad(medida.valor) }}</dd>
          <UProgress v-if="medida.valor !== null" :model-value="medida.valor" size="xs" aria-hidden="true" />
        </div>
      </dl>
      <p class="text-2xs text-text-dim">
        <template v-if="indicador.llegadasPorDia !== null">{{ formatearCantidad(Math.round(indicador.llegadasPorDia)) }} llegadas por día · </template>
        <template v-if="indicador.programacionOperada !== null">{{ textoPuntualidad(indicador.programacionOperada) }} de lo programado operó · </template>
        EUROCONTROL, {{ indicador.desde }} al {{ indicador.hasta }}
      </p>
    </li>
  </ul>
</template>
