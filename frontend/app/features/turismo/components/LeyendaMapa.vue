<script setup lang="ts">
import type { ClaveSeccion } from "../types/turismo";

/**
 * Leyenda del mapa que además filtra: cada sección es un botón que muestra u oculta sus
 * puntos. Nombra el color con texto, así la identidad nunca depende solo del color.
 */
defineProps<{
  secciones: { clave: ClaveSeccion; titulo: string; color: string; cantidad: number }[];
  aeropuertos: string[];
}>();
const ocultas = defineModel<ClaveSeccion[]>("ocultas", { default: () => [] });
/** Los aeropuertos suelen quedar lejos del centro y fuera del encuadre: cada uno lleva hasta él. */
const emit = defineEmits<{ verAeropuerto: [iata: string] }>();

function alternar(clave: ClaveSeccion) {
  ocultas.value = ocultas.value.includes(clave) ? ocultas.value.filter((c) => c !== clave) : [...ocultas.value, clave];
}
</script>

<template>
  <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
  <div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="Mostrar u ocultar secciones en el mapa">
    <UButton
      v-for="seccion in secciones"
      :key="seccion.clave"
      size="xs"
      color="neutral"
      :variant="ocultas.includes(seccion.clave) ? 'ghost' : 'outline'"
      class="rounded-full"
      :class="{ 'text-muted line-through decoration-text-muted/60': ocultas.includes(seccion.clave) }"
      :aria-pressed="!ocultas.includes(seccion.clave)"
      @click="alternar(seccion.clave)"
    >
      <span
        class="size-2.5 rounded-full border-2"
        :style="{ background: ocultas.includes(seccion.clave) ? 'transparent' : seccion.color, borderColor: seccion.color }"
        aria-hidden="true"
      />
      {{ seccion.titulo }}
      <span class="tabular-nums text-text-muted">{{ seccion.cantidad }}</span>
    </UButton>
  </div>
  <div v-if="aeropuertos.length" class="flex flex-wrap items-center gap-1" role="group" aria-label="Ver aeropuertos en el mapa">
    <UButton
      v-for="iata in aeropuertos"
      :key="iata"
      size="xs"
      color="neutral"
      variant="ghost"
      icon="i-lucide-plane"
      class="font-mono"
      :aria-label="`Ver el aeropuerto ${iata} en el mapa`"
      @click="emit('verAeropuerto', iata)"
    >
      {{ iata }}
    </UButton>
  </div>
  </div>
</template>
