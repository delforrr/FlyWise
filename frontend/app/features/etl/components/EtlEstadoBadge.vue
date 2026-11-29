<script setup lang="ts">
import { ETIQUETA_ESTADO, TONO_ESTADO, type EstadoVisible } from "../utils/estadoEtl";

/**
 * Estado de un servicio ETL. `compacta` es la de la tabla de servicios, `tabla` la del
 * monitoreo y el detalle, y `tarjeta` la de las tarjetas, con halo animado.
 */
const props = withDefaults(defineProps<{
  estado: EstadoVisible;
  presentacion?: "compacta" | "tabla" | "tarjeta";
  etiqueta?: string;
}>(), { presentacion: "tabla", etiqueta: undefined });

const tono = computed(() => TONO_ESTADO[props.estado]);
const texto = computed(() => props.etiqueta ?? ETIQUETA_ESTADO[props.estado]);
const clases = computed(() => {
  if (props.presentacion === "compacta") return ["font-mono text-3xs px-1.5", props.estado !== "idle" && "gap-1"];
  const borde = props.presentacion === "tarjeta" ? tono.value.borde : props.estado === "idle" ? "" : tono.value.borde.split(" ")[0];
  return ["gap-1.5 font-mono tabular-nums", props.presentacion === "tarjeta" ? "select-none text-xs" : "text-2xs", borde && `border ${borde}`];
});
</script>

<template>
  <UBadge :color="tono.color" variant="subtle" :size="presentacion === 'compacta' ? 'xs' : 'sm'" :class="clases">
    <span v-if="presentacion === 'tarjeta'" class="relative flex h-2 w-2 shrink-0">
      <span v-if="tono.halo" class="absolute inline-flex h-full w-full animate-ping rounded-full" :class="tono.halo" />
      <span class="relative inline-flex h-2 w-2 rounded-full" :class="tono.punto" />
    </span>
    <span v-else-if="estado !== 'idle'" class="h-1.5 w-1.5 rounded-full" :class="[tono.punto, tono.late && 'animate-ping']" />
    {{ texto }}
  </UBadge>
</template>
