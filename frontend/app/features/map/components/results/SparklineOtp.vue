<script setup lang="ts">
import { computed } from "vue";
import type { PuntoTendencia } from "../../types/map";
import { geometriaSparkline } from "../../utils/sparkline";

const props = withDefaults(defineProps<{
  puntos: PuntoTendencia[];
  ancho?: number;
  alto?: number;
}>(), { ancho: 120, alto: 28 });

const geometria = computed(() => geometriaSparkline(props.puntos.map((p) => p.otp15), props.ancho, props.alto));
const conDatos = computed(() => props.puntos.filter((p) => p.otp15 !== null));

// Resumen accesible: el gráfico no transmite nada que no diga este texto.
const descripcion = computed(() => {
  const datos = conDatos.value;
  if (!datos.length) return "Sin OTP-15 publicado en los últimos doce meses";
  const primero = datos[0]!;
  const ultimo = datos[datos.length - 1]!;
  return `OTP-15 en ${datos.length} de ${props.puntos.length} meses: ${primero.otp15!.toFixed(1)}% en ${primero.periodo}, ${ultimo.otp15!.toFixed(1)}% en ${ultimo.periodo}`;
});
</script>

<template>
  <svg
    :width="ancho"
    :height="alto"
    :viewBox="`-2 -2 ${ancho + 4} ${alto + 4}`"
    role="img"
    :aria-label="descripcion"
    class="overflow-visible text-primary"
    data-testid="sparkline-otp"
  >
    <title>{{ descripcion }}</title>
    <line
      v-for="(y, clave) in geometria.umbrales" :key="clave"
      x1="0" :x2="ancho" :y1="y" :y2="y"
      class="stroke-border-subtle" stroke-width="0.75" stroke-dasharray="2 2"
    />
    <path
      v-for="(trazo, i) in geometria.trazos" :key="i"
      :d="trazo" fill="none" stroke="currentColor" stroke-width="1.5"
      stroke-linecap="round" stroke-linejoin="round"
    />
    <circle v-for="(p, i) in geometria.puntosSueltos" :key="`s${i}`" :cx="p.x" :cy="p.y" r="1.5" fill="currentColor" />
    <circle v-if="geometria.ultimo" :cx="geometria.ultimo.x" :cy="geometria.ultimo.y" r="2.25" fill="currentColor" />
  </svg>
</template>
