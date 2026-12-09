<script setup lang="ts">
import { computed } from "vue";
import { geometriaSparkline } from "../../utils/sparkline";

/** Evolución de un porcentaje (0–100) con ejes, puntos y valores. */
const props = withDefaults(defineProps<{
  puntos: { periodo: string; otp15: number | null }[];
  /** Qué mide la serie: solo OTP-15 lleva los umbrales de la leyenda. */
  medida?: string;
}>(), { medida: "Puntualidad" });

const ANCHO = 320;
const ALTO = 150;
const MARGEN = { izquierda: 34, derecha: 18, arriba: 16, abajo: 22 };
const interior = { ancho: ANCHO - MARGEN.izquierda - MARGEN.derecha, alto: ALTO - MARGEN.arriba - MARGEN.abajo };
const MAXIMO_ETIQUETAS = 6;

/** El eje abarca solo lo publicado; los huecos intermedios se conservan. */
const serie = computed(() => {
  const desde = props.puntos.findIndex((p) => p.otp15 !== null);
  return desde < 0 ? [] : props.puntos.slice(desde, props.puntos.findLastIndex((p) => p.otp15 !== null) + 1);
});
const geometria = computed(() => geometriaSparkline(serie.value.map((p) => p.otp15), interior.ancho, interior.alto));
const y = (valor: number) => interior.alto * (1 - Math.min(100, Math.max(0, valor)) / 100);
const marcas = computed(() => (props.medida === "Puntualidad" ? [0, 60, 85, 100] : [0, 50, 100]));

const mes = new Intl.DateTimeFormat("es-AR", { month: "short", year: "2-digit", timeZone: "UTC" });
const dia = new Intl.DateTimeFormat("es-AR", { day: "2-digit", month: "2-digit", timeZone: "UTC" });
const rotulo = (periodo: string) => (periodo.length === 7 ? mes : dia).format(new Date(periodo));

// Con muchos períodos se rotulan solo los extremos.
const marcados = computed(() => serie.value.flatMap((punto, i) => {
  if (punto.otp15 === null) return [];
  const extremo = i === 0 || i === serie.value.length - 1;
  return [{
    x: serie.value.length > 1 ? (i * interior.ancho) / (serie.value.length - 1) : interior.ancho / 2,
    y: y(punto.otp15),
    valor: `${Math.round(punto.otp15)}%`,
    periodo: rotulo(punto.periodo),
    rotulado: extremo || serie.value.length <= MAXIMO_ETIQUETAS,
  }];
}));
const descripcion = computed(() =>
  `${props.medida}: ${marcados.value.map((p) => `${p.periodo} ${p.valor}`).join(", ")}`);
</script>

<template>
  <svg
    v-if="marcados.length > 1"
    :viewBox="`0 0 ${ANCHO} ${ALTO}`"
    class="h-auto w-full text-primary"
    role="img"
    :aria-label="descripcion"
    data-testid="grafico-tendencia"
  >
    <title>{{ descripcion }}</title>
    <g :transform="`translate(${MARGEN.izquierda} ${MARGEN.arriba})`" font-size="9">
      <g v-for="marca in marcas" :key="marca">
        <line x1="0" :x2="interior.ancho" :y1="y(marca)" :y2="y(marca)" class="stroke-border-subtle" stroke-width="0.75" :stroke-dasharray="marca ? '3 3' : undefined" />
        <text x="-6" :y="y(marca) + 3" text-anchor="end" class="fill-text-dim">{{ marca }}%</text>
      </g>
      <path v-for="(trazo, i) in geometria.trazos" :key="i" :d="trazo" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
      <g v-for="punto in marcados" :key="punto.x">
        <circle :cx="punto.x" :cy="punto.y" r="3" fill="currentColor" />
        <template v-if="punto.rotulado">
          <text :x="punto.x" :y="punto.y - 7" text-anchor="middle" font-weight="700" class="fill-text-main">{{ punto.valor }}</text>
          <text :x="punto.x" :y="interior.alto + 15" text-anchor="middle" class="fill-text-muted">{{ punto.periodo }}</text>
        </template>
      </g>
    </g>
  </svg>
</template>
