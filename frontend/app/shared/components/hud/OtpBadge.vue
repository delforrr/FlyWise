<script setup lang="ts">
import { computed } from "vue";
import type { NivelOtp } from "~/types/route";
import { PRESENTACION_NIVEL, tieneResultado } from "~/shared/utils/nivelOtp";

const props = defineProps<{
  nivel: NivelOtp;
  /** Resultado publicado; sin él, la leyenda muestra el rango del nivel. */
  otp15?: number | null;
}>();

const presentacion = computed(() => PRESENTACION_NIVEL[props.nivel]);
const conResultado = computed(() => tieneResultado(props.nivel));
const valor = computed(() =>
  props.otp15 != null ? `${props.otp15.toFixed(1)}% OTP-15` : presentacion.value.rango,
);
const ariaLabel = computed(() =>
  conResultado.value
    ? `Confiabilidad ${presentacion.value.etiqueta}: ${props.otp15 != null ? `${props.otp15.toFixed(1)}%` : valor.value} OTP-15`
    : presentacion.value.etiqueta,
);
</script>

<template>
  <UBadge
    :color="presentacion.color"
    variant="subtle"
    size="sm"
    role="status"
    :aria-label="ariaLabel"
    class="font-mono font-medium rounded-full select-none gap-1.5 inline-flex items-center"
  >
    <span class="inline-flex items-center gap-1 shrink-0" aria-hidden="true">
      <span class="inline-block w-1.5 h-1.5 rounded-full animate-pulse shrink-0" :class="presentacion.punto" />
      <UIcon :name="presentacion.icono" class="w-3.5 h-3.5 shrink-0" />
    </span>
    <span>{{ presentacion.etiqueta }}</span>
    <span v-if="conResultado && valor" class="font-mono tabular-nums">({{ valor }})</span>
  </UBadge>
</template>
