<script setup lang="ts">
import { formatearDistancia } from "~/shared/utils/formato";
import { computed } from "vue";
import type { FlightRoute } from "~/shared/types/route";
import { textoOtp } from "~/shared/utils/nivelOtp";
import { textoCancelacion, textoDemora } from "~/shared/utils/metricasTramo";
import { destinoConectado } from "../../utils/conexionesHub";

const props = defineProps<{
  ruta: FlightRoute;
  hubId?: string | null;
}>();

const emit = defineEmits<{
  select: [id: string];
}>();

const destino = computed(() => destinoConectado(props.ruta, props.hubId));

const etiqueta = computed(() => {
  const { ruta } = props;
  const otpText = textoOtp(ruta.puntualidad.resultado);
  return `Ruta hacia ${destino.value.ciudad} (${destino.value.iata}), operada por ${ruta.primaryAirline}. Distancia ${formatearDistancia(ruta.distanciaKm)}. Puntualidad ${otpText}. Cancelación ${textoCancelacion(ruta.puntualidad.resultado.tasaCancelacion)}. Demora promedio ${textoDemora(ruta.puntualidad.resultado.demoraPromedioMin)}. Elegila como destino.`;
});
</script>

<template>
  <button
    type="button"
    :aria-label="etiqueta"
    class="group relative flex flex-col gap-2 p-3 rounded-xl bg-surface-base/60 hover:bg-surface-accent/80 border border-border-subtle/70 hover:border-primary/50 shadow-xs cursor-pointer select-none transform-gpu hover:translate-x-0.5 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-1 focus-visible:ring-offset-surface-card w-full text-left"
    @click="emit('select', destino.id)"
  >
    <!-- Fila 1: IATA Badge + Ciudad Destino (izquierda) y OTP Badge + Chevron (derecha) -->
    <div class="flex items-center justify-between gap-2.5">
      <div class="flex items-center gap-2.5 min-w-0">
        <span
          class="inline-flex items-center justify-center min-w-10 h-7.5 px-2 rounded-lg font-mono font-bold text-xs tracking-wider bg-surface-accent border border-border-subtle/80 text-text-main group-hover:text-primary group-hover:border-primary/40 transition-colors shadow-2xs shrink-0"
        >
          {{ destino.iata }}
        </span>
        <span
          class="font-bold text-sm text-text-main group-hover:text-primary transition-colors leading-tight"
        >
          {{ destino.ciudad }}
        </span>
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <OtpBadge :nivel="ruta.puntualidad.resultado.nivel" :otp15="ruta.puntualidad.resultado.otp15" />
        <UIcon
          name="i-lucide-chevron-right"
          class="w-4 h-4 text-text-dim group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0"
          aria-hidden="true"
        />
      </div>
    </div>

    <!-- Fila 2: Nombre Completo del Aeropuerto de Destino (sin truncar) -->
    <div
      v-if="destino.nombre"
      class="flex items-center gap-1.5 text-xs text-text-dim leading-snug"
    >
      <UIcon
        name="i-lucide-building-2"
        class="w-3.5 h-3.5 text-text-dim shrink-0"
      />
      <span class="font-normal text-text-muted wrap-break-word">
        {{ destino.nombre }}
      </span>
    </div>

    <!-- Fila 2b: Cancelación y demora promedio del mes -->
    <dl class="flex items-center gap-4 text-2xs font-mono text-text-muted" data-testid="metricas-conexion">
      <div class="flex items-center gap-1">
        <dt class="text-text-dim">Cancelación</dt>
        <dd class="font-semibold tabular-nums text-text-main">{{ textoCancelacion(ruta.puntualidad.resultado.tasaCancelacion) }}</dd>
      </div>
      <div class="flex items-center gap-1">
        <dt class="text-text-dim">Demora prom.</dt>
        <dd class="font-semibold tabular-nums text-text-main">{{ textoDemora(ruta.puntualidad.resultado.demoraPromedioMin) }}</dd>
      </div>
    </dl>

    <!-- Fila 3: Datos Operacionales (Tramo + Aerolínea Completa + Distancia) -->
    <div
      class="flex items-center justify-between gap-2 pt-1.5 border-t border-border-subtle/40 text-2xs font-mono text-text-muted flex-wrap"
    >
      <div class="flex items-center gap-1.5 flex-wrap min-w-0">
        <span class="text-text-dim font-bold">
          {{ destino.hubIata }} ➔
          {{ destino.iata }}
        </span>
        <span class="text-border-subtle">·</span>
        <span class="font-semibold text-text-main">
          {{ ruta.primaryAirline }}
        </span>
        <template v-if="ruta.aerolineas?.length > 1">
          <span
            class="text-4xs px-1.5 py-0.5 rounded bg-surface-accent text-text-dim border border-border-subtle/50 font-sans"
          >
            +{{ ruta.aerolineas.length - 1 }} aerolínea{{
              ruta.aerolineas.length > 2 ? "s" : ""
            }}
          </span>
        </template>
      </div>

      <div
        class="flex items-center gap-1 font-mono text-2xs tabular-nums text-text-muted shrink-0"
        title="Distancia en línea recta"
      >
        <UIcon
          name="i-lucide-milestone"
          class="w-3.5 h-3.5 text-text-dim shrink-0"
        />
        <span>{{ formatearDistancia(ruta.distanciaKm) }}</span>
      </div>
    </div>
  </button>
</template>
