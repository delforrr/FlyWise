<script setup lang="ts">
import { formatearPorcentaje } from "~/shared/utils/formato";
import { computed } from "vue";
import type { RouteAirline } from "~/shared/types/route";
import type { PuntoTendencia } from "../../types/map";
import SparklineOtp from "~/shared/components/data/SparklineOtp.vue";
import { textoCancelacion, textoDemora } from "~/shared/utils/metricasTramo";
import { PRESENTACION_NIVEL, tieneResultado } from "~/shared/utils/nivelOtp";

// La API publica la puntualidad por ruta; al elegir una aerolínea se vuelve a consultar el OTP con ese filtro.
const props = defineProps<{
  aerolinea: RouteAirline;
  /** Serie mensual de la aerolínea en el par; vacía mientras carga o sin datos. */
  tendencia?: PuntoTendencia[];
  /** Sin métrica publicada no hay OTP que filtrar. */
  seleccionable?: boolean;
  seleccionada?: boolean;
}>();
defineEmits<{ elegir: [] }>();
const conTendencia = computed(() => (props.tendencia ?? []).filter((p) => p.otp15 !== null).length > 1);
</script>

<template>
  <component
    :is="seleccionable ? 'button' : 'div'"
    :type="seleccionable ? 'button' : undefined"
    :aria-pressed="seleccionable ? !!seleccionada : undefined"
    :title="seleccionable ? (seleccionada ? 'Quitar el filtro de esta aerolínea' : 'Ver la puntualidad de esta aerolínea') : 'Sin datos de puntualidad para esta aerolínea'"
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
    <span class="flex-1 min-w-0">
      <span class="block font-semibold text-text-main text-xs leading-tight wrap-break-word">
        {{ aerolinea.nombreAerolinea }}
      </span>
      <span
        v-if="aerolinea.puntualidad && (aerolinea.puntualidad.tasaCancelacion !== null || aerolinea.puntualidad.demoraPromedioMin !== null)"
        class="mt-0.5 block font-mono text-3xs text-text-muted"
        data-testid="metricas-aerolinea"
      >
        Cancelación {{ textoCancelacion(aerolinea.puntualidad.tasaCancelacion) }} · Demora prom. {{ textoDemora(aerolinea.puntualidad.demoraPromedioMin) }}
      </span>
    </span>
    <SparklineOtp v-if="conTendencia" :puntos="tendencia!" :ancho="48" :alto="16" class="shrink-0" />
    <span
      v-if="aerolinea.puntualidad && tieneResultado(aerolinea.puntualidad.nivel) && aerolinea.puntualidad.otp15 !== null"
      class="shrink-0 font-mono text-xs font-bold tabular-nums"
      :class="PRESENTACION_NIVEL[aerolinea.puntualidad.nivel].texto"
      :aria-label="`Puntualidad ${formatearPorcentaje(aerolinea.puntualidad.otp15)}`"
    >{{ formatearPorcentaje(aerolinea.puntualidad.otp15) }}</span>
    <span v-else class="shrink-0 font-mono text-3xs text-text-dim">Sin datos</span>
    <UIcon v-if="seleccionada" name="i-lucide-check" class="size-4 shrink-0 text-primary" aria-hidden="true" />
  </component>
</template>
