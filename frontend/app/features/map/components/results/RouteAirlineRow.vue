<script setup lang="ts">
import type { RouteAirline } from "~/shared/types/route";
import { PRESENTACION_NIVEL, tieneResultado } from "~/shared/utils/nivelOtp";

// La API publica la puntualidad por ruta; al elegir una aerolínea se vuelve a consultar el OTP con ese filtro.
defineProps<{
  aerolinea: RouteAirline;
  /** Sin métrica publicada no hay OTP que filtrar. */
  seleccionable?: boolean;
  seleccionada?: boolean;
}>();
defineEmits<{ elegir: [] }>();
</script>

<template>
  <component
    :is="seleccionable ? 'button' : 'div'"
    :type="seleccionable ? 'button' : undefined"
    :aria-pressed="seleccionable ? !!seleccionada : undefined"
    :title="seleccionable ? (seleccionada ? 'Quitar el filtro de esta aerolínea' : 'Ver el OTP de esta aerolínea') : 'Sin OTP publicado para esta aerolínea'"
    class="flex w-full items-center gap-2 min-w-0 text-left text-xs py-2 px-3 rounded-xl border shadow-xs transition"
    :class="[
      seleccionada ? 'bg-primary/10 border-primary' : 'bg-surface-base/50 border-border-subtle/50',
      seleccionable ? 'cursor-pointer hover:border-primary/60' : 'opacity-70',
    ]"
    @click="seleccionable && $emit('elegir')"
  >
    <span
      class="inline-flex items-center justify-center w-8 h-6 rounded text-3xs font-mono font-bold tabular-nums tracking-wider bg-surface-accent border border-border-subtle/70 text-primary shrink-0 shadow-xs"
      :title="`Código IATA: ${aerolinea.codigoAerolinea}`"
    >
      {{ aerolinea.codigoAerolinea }}
    </span>
    <span class="flex-1 font-semibold text-text-main text-xs leading-tight wrap-break-word">
      {{ aerolinea.nombreAerolinea }}
    </span>
    <span
      v-if="aerolinea.puntualidad && tieneResultado(aerolinea.puntualidad.nivel) && aerolinea.puntualidad.otp15 !== null"
      class="shrink-0 font-mono text-xs font-bold tabular-nums"
      :class="PRESENTACION_NIVEL[aerolinea.puntualidad.nivel].texto"
      :aria-label="`OTP-15 ${aerolinea.puntualidad.otp15.toFixed(1)}%`"
    >{{ aerolinea.puntualidad.otp15.toFixed(1) }}%</span>
    <span v-else class="shrink-0 font-mono text-3xs text-text-dim">Sin OTP</span>
    <UIcon v-if="seleccionada" name="i-lucide-check" class="size-4 shrink-0 text-primary" aria-hidden="true" />
  </component>
</template>
