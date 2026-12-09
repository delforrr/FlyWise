<script setup lang="ts">
import { nombreMes } from "~/shared/utils/mesObservado";
import { computed } from "vue";
import GraficoTendencia from "~/shared/components/data/GraficoTendencia.vue";
import { useIndicadoresAeropuerto } from "~/shared/composables/useIndicadoresAeropuerto";
import { formatearCantidad } from "~/shared/utils/formato";
import { textoPuntualidad } from "~/shared/utils/presentacionIndicadores";
import type { AeropuertoDeCiudad } from "../types/turismo";
import BloqueFicha from "./BloqueFicha.vue";

const props = defineProps<{ aeropuerto: AeropuertoDeCiudad }>();
const { datos, estado } = useIndicadoresAeropuerto(() => props.aeropuerto.id);
const puntualidad = computed(() => datos.value?.puntualidad ?? null);
const actividad = computed(() => datos.value?.actividad ?? null);
const tendencia = computed(() => (puntualidad.value?.tendencia ?? []).map(({ hasta, valor }) => ({ periodo: hasta, otp15: valor })));
const estadoBloque = computed(() =>
  estado.value === "listo" && !puntualidad.value && !actividad.value ? "vacio" : estado.value);
</script>

<template>
  <BloqueFicha
    :id="`aeropuerto-${aeropuerto.iata}`"
    :titulo="`El aeropuerto · ${aeropuerto.iata}`"
    icono="i-lucide-tower-control"
    :estado="estadoBloque"
    mensaje-vacio="Ninguna fuente publicó indicadores de este aeropuerto."
  >
    <p class="mb-3 text-sm text-text-muted">{{ aeropuerto.nombre }}</p>
    <div v-if="puntualidad" class="space-y-2 text-sm">
      <h3 class="font-semibold">Puntualidad de llegada</h3>
      <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt>Semana del {{ puntualidad.desde }} al {{ puntualidad.hasta }}</dt>
        <dd class="tabular-nums">{{ textoPuntualidad(puntualidad.semanal) }}</dd>
        <dt>Acumulado del año</dt>
        <dd class="tabular-nums">{{ textoPuntualidad(puntualidad.acumuladoAnual) }}</dd>
      </dl>
      <GraficoTendencia v-if="tendencia.length" :puntos="tendencia" medida="Puntualidad de llegada" class="max-w-md" />
    </div>
    <div v-if="actividad" class="mt-4 space-y-2 text-sm">
      <h3 class="font-semibold">Actividad en {{ nombreMes(actividad.periodo).toLowerCase() }}</h3>
      <p class="tabular-nums">{{ formatearCantidad(actividad.despegues) }} despegues · {{ formatearCantidad(actividad.aterrizajes) }} aterrizajes</p>
      <ul v-if="actividad.destinos.length" aria-label="Destinos con más despegues">
        <li v-for="destino in actividad.destinos" :key="destino.codigo">
          {{ destino.nombre ?? destino.codigo }} · {{ formatearCantidad(destino.despegues) }} despegues
        </li>
      </ul>
    </div>
    <template #fuente>
      {{ [puntualidad?.atribucion, actividad?.atribucion].filter(Boolean).join(" · ") }}
    </template>
  </BloqueFicha>
</template>
