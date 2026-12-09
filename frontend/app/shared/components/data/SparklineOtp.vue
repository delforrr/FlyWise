<script setup lang="ts">
import { nombreMes } from "~/shared/utils/mesObservado";
import { formatearPorcentaje } from "~/shared/utils/formato";
import { computed } from "vue";
import { geometriaSparkline } from "../../utils/sparkline";

/** «2026-03» se lee como mes; otras granularidades quedan como llegan. */
const rotulo = (periodo: string) => (periodo.length === 7 ? nombreMes(periodo).toLowerCase() : periodo);

const props = withDefaults(defineProps<{
  /** Porcentajes 0–100 por período; `null` es un período sin dato. */
  puntos: { periodo: string; otp15: number | null }[];
  ancho?: number;
  alto?: number;
  /** Qué mide la serie: solo OTP-15 lleva los umbrales de la leyenda. */
  medida?: string;
}>(), { ancho: 120, alto: 28, medida: "Puntualidad" });

/** El eje abarca solo lo publicado: dos meses sueltos al final de un año no se leen. */
const valores = computed(() => {
  const serie = props.puntos.map((p) => p.otp15);
  const desde = serie.findIndex((v) => v !== null);
  return desde < 0 ? serie : serie.slice(desde, serie.findLastIndex((v) => v !== null) + 1);
});
const geometria = computed(() => geometriaSparkline(valores.value, props.ancho, props.alto));
const conDatos = computed(() => props.puntos.filter((p) => p.otp15 !== null));

// Resumen accesible: el gráfico no transmite nada que no diga este texto.
const descripcion = computed(() => {
  const datos = conDatos.value;
  if (!datos.length) return `${props.medida}: sin datos en los últimos doce meses`;
  const primero = datos[0]!;
  const ultimo = datos[datos.length - 1]!;
  return `${props.medida} en ${datos.length} de ${props.puntos.length} ${props.medida === "Puntualidad" ? "meses" : "períodos"}: ${formatearPorcentaje(primero.otp15!)} en ${rotulo(primero.periodo)}, ${formatearPorcentaje(ultimo.otp15!)} en ${rotulo(ultimo.periodo)}`;
});
</script>

<template>
  <svg
    v-if="conDatos.length !== 1"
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
      v-for="(y, clave) in medida === 'Puntualidad' ? geometria.umbrales : {}" :key="clave"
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
