<script setup lang="ts">
import type { ClimaDestino } from "../types/turismo";
import { useContador } from "../composables/useContador";
import { describirMeses, diaCorto, grados, presentacionTiempo } from "../utils/clima";
import GraficoClimaMensual from "./GraficoClimaMensual.vue";

/** Clima de la ciudad: ahora, los próximos días y cuándo conviene ir. */
const props = defineProps<{ clima: ClimaDestino }>();

/** Desde esta probabilidad se muestra la lluvia del día: por debajo es ruido. */
const LLUVIA_VISIBLE = 20;

const actual = computed(() => props.clima.actual);
const tiempoActual = computed(() => actual.value && presentacionTiempo(actual.value.codigo, actual.value.esDeDia));
const numeroTemperatura = useTemplateRef<HTMLElement>("numeroTemperatura");
const temperatura = useContador(() => Math.round(actual.value?.temperatura ?? 0), numeroTemperatura);
const hora = computed(() => actual.value?.hora.slice(11, 16) ?? null);
const epoca = computed(() => {
  const mejor = props.clima.mejorEpoca;
  return mejor?.meses.length ? { texto: describirMeses(mejor.meses), templados: mejor.criterio === "mas-templados" } : null;
});
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-stretch gap-4">
      <div v-if="actual && tiempoActual" class="flex min-w-48 items-center gap-3">
        <UIcon :name="tiempoActual.icono" class="size-12 shrink-0 text-primary" aria-hidden="true" />
        <div>
          <p ref="numeroTemperatura" class="font-display text-4xl font-semibold leading-none tabular-nums text-text-main">
            <span class="sr-only">Ahora: </span>{{ temperatura }}°
          </p>
          <p class="mt-1 text-sm text-text-main">{{ tiempoActual.texto }}</p>
          <p class="text-xs text-text-muted">
            <template v-if="actual.sensacion !== null">Sensación {{ grados(actual.sensacion) }} · </template>
            <template v-if="hora">{{ hora }} hora local</template>
          </p>
        </div>
      </div>

      <div
        v-if="epoca"
        class="flex min-w-56 flex-1 items-start gap-2.5 rounded-xl border border-border-subtle bg-surface-accent/40 px-3.5 py-3"
      >
        <UIcon name="i-lucide-calendar-heart" class="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
        <div>
          <p class="text-sm text-text-main">
            Mejor época: <strong class="font-semibold">{{ epoca.texto }}</strong>
          </p>
          <p class="text-xs text-text-muted">
            <template v-if="epoca.templados">Ningún mes es templado y seco; estos son los menos extremos.</template>
            <template v-else>Máximas entre 18 y 28 °C y sin lluvias fuertes, según los últimos 5 años.</template>
          </p>
        </div>
      </div>
    </div>

    <ol v-if="clima.dias.length" class="grid grid-cols-5 gap-1.5 sm:gap-2" aria-label="Pronóstico de los próximos días">
      <li
        v-for="(dia, indice) in clima.dias"
        :key="dia.fecha"
        class="flex flex-col items-center gap-1 rounded-xl border border-border-subtle/70 bg-surface-base/60 px-1 py-2.5 text-center"
      >
        <span class="text-xs font-medium text-text-main">{{ diaCorto(dia.fecha, indice === 0) }}</span>
        <UIcon :name="presentacionTiempo(dia.codigo).icono" class="size-6 text-text-muted" :aria-label="presentacionTiempo(dia.codigo).texto" />
        <span class="text-sm tabular-nums">
          <span class="font-semibold text-text-main">{{ grados(dia.maxima) }}</span>
          <span class="text-text-muted"> {{ grados(dia.minima) }}</span>
        </span>
        <span
          v-if="dia.probabilidadLluvia !== null && dia.probabilidadLluvia >= LLUVIA_VISIBLE"
          class="flex items-center gap-0.5 text-2xs tabular-nums text-text-muted"
        >
          <UIcon name="i-lucide-droplet" class="size-3" aria-hidden="true" />{{ dia.probabilidadLluvia }} %
          <span class="sr-only">de probabilidad de lluvia</span>
        </span>
      </li>
    </ol>

    <GraficoClimaMensual v-if="clima.mensual?.length" :meses="clima.mensual" :mejores="clima.mejorEpoca?.meses ?? []" />
  </div>
</template>
