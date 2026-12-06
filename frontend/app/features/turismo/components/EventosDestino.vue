<script setup lang="ts">
import type { EventoCercano } from "../types/turismo";
import { periodoEvento, PRESENTACION_ALERTA, tipoEvento } from "../utils/presentacionTurismo";

/** Eventos de GDACS de los últimos 30 días cerca de la ciudad, del más grave al más leve. */
defineProps<{ eventos: EventoCercano[] }>();
const numero = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
</script>

<template>
  <ul class="space-y-2">
    <li v-for="evento in eventos" :key="evento.id" class="flex items-start gap-3 rounded-xl border border-border-subtle/70 bg-surface-base/60 p-3">
      <UIcon :name="tipoEvento(evento.tipo).icono" class="mt-0.5 size-5 shrink-0 text-text-muted" aria-hidden="true" />
      <div class="min-w-0 flex-1">
        <p class="flex flex-wrap items-center gap-2 text-sm font-semibold text-text-main">
          {{ tipoEvento(evento.tipo).nombre }}
          <UBadge :color="PRESENTACION_ALERTA[evento.nivel].color" variant="subtle" size="sm">
            {{ PRESENTACION_ALERTA[evento.nivel].etiqueta }}
          </UBadge>
        </p>
        <p class="text-xs text-text-muted" lang="en">{{ evento.nombre }}</p>
        <p class="mt-1 text-xs text-text-muted">
          {{ periodoEvento(evento) }}
          <template v-if="evento.tipo === 'DR'"> · afecta al país</template>
          <template v-else> · a {{ numero.format(evento.distanciaKm) }} km</template>
          <template v-if="evento.severidad"> · <span lang="en">{{ evento.severidad }}</span></template>
        </p>
      </div>
      <UButton
        v-if="evento.url"
        :to="evento.url"
        target="_blank"
        rel="noopener noreferrer"
        size="xs"
        variant="ghost"
        color="neutral"
        icon="i-lucide-external-link"
        :aria-label="`Informe de GDACS: ${tipoEvento(evento.tipo).nombre} (abre en otra pestaña)`"
      />
    </li>
  </ul>
</template>
