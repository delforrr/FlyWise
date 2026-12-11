<script setup lang="ts">
import type { MesClima } from "../types/turismo";
import { abreviaturaMes, grados, inicialMes, nombreDelMes } from "../utils/clima";

/**
 * Clima de cada mes en dos gráficos que comparten el eje de los meses: el rango de
 * temperatura (de la mínima a la máxima media) y la lluvia. Son dos escalas distintas,
 * por eso no comparten eje vertical. La mejor época se resalta en color y además con una
 * marca bajo el mes; el detalle de cada mes se lee al pasar el puntero, y una tabla oculta
 * lo ofrece a los lectores de pantalla.
 */
const props = defineProps<{ meses: MesClima[]; mejores: number[] }>();

const PASO = 5;
const escala = computed(() => {
  const minimo = Math.floor(Math.min(...props.meses.map((m) => m.minima)) / PASO) * PASO;
  const maximo = Math.ceil(Math.max(...props.meses.map((m) => m.maxima)) / PASO) * PASO;
  return { minimo, maximo, rango: Math.max(maximo - minimo, PASO) };
});
const marcas = computed(() => {
  const { minimo, maximo } = escala.value;
  const medio = Math.round((minimo + maximo) / 2 / PASO) * PASO;
  return [...new Set([maximo, medio, minimo])];
});
const lluviaMaxima = computed(() => Math.max(...props.meses.map((m) => m.lluvia), 1));
const posicion = (grado: number) => `${((grado - escala.value.minimo) / escala.value.rango) * 100}%`;
const barra = (mes: MesClima) => ({
  bottom: posicion(mes.minima),
  height: `${((mes.maxima - mes.minima) / escala.value.rango) * 100}%`,
});
const esMejor = (mes: number) => props.mejores.includes(mes);

const mesActual = new Date().getMonth() + 1;
const elegido = ref<number | null>(null);
const detalle = computed(() => {
  const numero = elegido.value ?? (props.meses.some((m) => m.mes === mesActual) ? mesActual : props.meses[0]?.mes);
  return props.meses.find((m) => m.mes === numero) ?? null;
});
const descripcion = (mes: MesClima) =>
  `${nombreDelMes(mes.mes)}: máxima ${grados(mes.maxima)}, mínima ${grados(mes.minima)}, ${mes.lluvia} mm de lluvia${esMejor(mes.mes) ? ", mejor época" : ""}`;
</script>

<template>
  <figure class="space-y-2">
    <figcaption class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <span class="text-sm font-medium text-text-main">Promedios de cada mes</span>
      <span v-if="detalle" class="text-xs tabular-nums text-text-muted" aria-live="polite">
        <span class="font-semibold capitalize text-text-main">{{ nombreDelMes(detalle.mes) }}</span>
        · máx {{ grados(detalle.maxima) }} · mín {{ grados(detalle.minima) }} · {{ detalle.lluvia }} mm
      </span>
    </figcaption>

    <div class="grid grid-cols-[2rem_1fr] gap-x-2" aria-hidden="true">
      <!-- Temperatura -->
      <div class="relative h-40 text-right text-2xs tabular-nums text-text-muted">
        <span v-for="marca in marcas" :key="marca" class="absolute right-0 translate-y-1/2" :style="{ bottom: posicion(marca) }">{{ grados(marca) }}</span>
      </div>
      <div class="relative h-40">
        <span
          v-for="marca in marcas"
          :key="marca"
          class="absolute inset-x-0 border-t border-border-subtle/60"
          :style="{ bottom: posicion(marca) }"
        />
        <div class="relative grid h-full grid-cols-12">
          <div
            v-for="mes in meses"
            :key="mes.mes"
            class="group relative h-full"
            @pointerenter="elegido = mes.mes"
            @pointerleave="elegido = null"
          >
            <span
              class="clima-barra absolute left-1/2 w-2.5 -translate-x-1/2 rounded-full transition-[filter] group-hover:brightness-110 sm:w-3"
              :class="esMejor(mes.mes) ? 'clima-barra--mejor' : 'clima-barra--resto'"
              :style="barra(mes)"
            />
          </div>
        </div>
      </div>

      <!-- Lluvia -->
      <div class="relative h-12 text-right text-2xs text-text-muted">
        <span class="absolute bottom-0 right-0">mm</span>
      </div>
      <div class="grid h-12 grid-cols-12 items-end border-b border-border-subtle/60">
        <div
          v-for="mes in meses"
          :key="mes.mes"
          class="flex h-full items-end justify-center"
          @pointerenter="elegido = mes.mes"
          @pointerleave="elegido = null"
        >
          <span class="clima-lluvia w-2.5 rounded-t-sm sm:w-3" :style="{ height: `${(mes.lluvia / lluviaMaxima) * 100}%` }" />
        </div>
      </div>

      <!-- Meses -->
      <span />
      <div class="grid grid-cols-12 pt-1 text-center text-2xs">
        <span
          v-for="mes in meses"
          :key="mes.mes"
          class="flex flex-col items-center gap-0.5"
          :class="esMejor(mes.mes) ? 'font-semibold text-text-main' : 'text-text-muted'"
        >
          <span class="sm:hidden">{{ inicialMes(mes.mes) }}</span>
          <span class="hidden capitalize sm:inline">{{ abreviaturaMes(mes.mes) }}</span>
          <span class="h-0.5 w-3 rounded-full" :class="esMejor(mes.mes) ? 'clima-barra--mejor' : ''" />
        </span>
      </div>
    </div>

    <div class="flex flex-wrap gap-x-4 gap-y-1 text-2xs text-text-muted" aria-hidden="true">
      <span class="flex items-center gap-1.5"><span class="clima-barra--mejor h-2.5 w-2.5 rounded-full" />Mejor época</span>
      <span class="flex items-center gap-1.5"><span class="clima-barra--resto h-2.5 w-2.5 rounded-full" />Resto del año (de la mínima a la máxima)</span>
      <span class="flex items-center gap-1.5"><span class="clima-lluvia h-2.5 w-2.5 rounded-sm" />Lluvia del mes</span>
    </div>

    <table class="sr-only">
      <caption>Promedios mensuales de temperatura y lluvia</caption>
      <thead>
        <tr><th scope="col">Mes</th><th scope="col">Máxima</th><th scope="col">Mínima</th><th scope="col">Lluvia</th><th scope="col">Mejor época</th></tr>
      </thead>
      <tbody>
        <tr v-for="mes in meses" :key="mes.mes" :aria-label="descripcion(mes)">
          <th scope="row">{{ nombreDelMes(mes.mes) }}</th>
          <td>{{ grados(mes.maxima) }}</td>
          <td>{{ grados(mes.minima) }}</td>
          <td>{{ mes.lluvia }} mm</td>
          <td>{{ esMejor(mes.mes) ? "Sí" : "No" }}</td>
        </tr>
      </tbody>
    </table>
  </figure>
</template>

<style scoped>
/* Resalte validado con el script de dataviz: el gris es el contexto (sin tono a
   propósito) y la mejor época lleva además la marca bajo el mes y la tabla. */
.clima-barra--mejor {
  background: #006194;
}
.clima-barra--resto {
  background: #94a3b8;
}
.clima-lluvia {
  background: color-mix(in srgb, #94a3b8 55%, transparent);
}
.dark .clima-barra--mejor {
  background: #0ea5e9;
}
.dark .clima-barra--resto {
  background: #64748b;
}
.dark .clima-lluvia {
  background: color-mix(in srgb, #64748b 70%, transparent);
}
@media (prefers-reduced-motion: no-preference) {
  .clima-barra,
  .clima-lluvia {
    transform-origin: bottom;
    transition: transform 700ms cubic-bezier(0.2, 0.7, 0.2, 1) 150ms;
  }
  .is-oculto .clima-barra,
  .is-oculto .clima-lluvia {
    transform: scaleY(0);
  }
}
</style>
