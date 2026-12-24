<script setup lang="ts">
import { computed } from "vue";

/** «45 s», «12 min», «5 h» o «5 días»: la espera de cuota puede durar días. */
function duracion(segundos: number) {
  if (segundos < 60) return `${segundos} s`;
  if (segundos < 3600) return `${Math.round(segundos / 60)} min`;
  if (segundos < 172800) return `${Math.round(segundos / 3600)} h`;
  return `${Math.round(segundos / 86400)} días`;
}

/** Estado de un servicio de carga: credencial, programación y cuota. */
const props = withDefaults(defineProps<{
  etiqueta: string;
  /** `null`: la fuente es pública y no requiere credencial. */
  credencial?: boolean | null;
  pausado: boolean;
  /** Solo algunas de las fuentes del servicio están pausadas. */
  parcial?: boolean;
  /** `null`: la fuente no impone cuota. */
  esperaCuotaSegundos?: number | null;
  /** Ritmo de la fuente («1 llamada cada 6 s»), si lo impone. */
  ritmo?: string | null;
}>(), { credencial: null, parcial: false, esperaCuotaSegundos: null, ritmo: null });

const cuota = computed(() => {
  if (props.esperaCuotaSegundos === null) return "Sin límite de cuota";
  if (props.esperaCuotaSegundos) return `Cuota: espera de ${duracion(props.esperaCuotaSegundos)}`;
  return ["Cuota disponible", props.ritmo].filter(Boolean).join(" · ");
});
</script>

<template>
  <div class="flex flex-wrap gap-2" :aria-label="etiqueta">
    <UBadge
      :color="credencial === null ? 'neutral' : credencial ? 'success' : 'error'"
      variant="subtle"
      :label="credencial === null ? 'Sin credencial requerida' : credencial ? 'Credencial configurada' : 'Sin credencial'"
    />
    <UBadge
      :color="pausado || parcial ? 'warning' : 'success'"
      variant="subtle"
      :label="pausado ? 'Servicio pausado' : parcial ? 'Servicio parcialmente activo' : 'Servicio activo'"
    />
    <UBadge
      :color="esperaCuotaSegundos ? 'warning' : 'neutral'"
      variant="subtle"
      :label="cuota"
    />
  </div>
</template>
