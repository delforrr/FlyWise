<script setup lang="ts">
import { useCountryLocale } from '~/shared/composables/useCountryLocale';
import { computed } from "vue";
import { formatearCantidad, formatearCoordenadas } from "~/shared/utils/formato";
import type { Aeropuerto } from "~/shared/types/airport";
import { useIndicadoresAeropuerto } from "~/shared/composables/useIndicadoresAeropuerto";
import { textoPuntualidad } from "~/shared/utils/presentacionIndicadores";
const { countryName } = useCountryLocale();

const props = defineProps<{
  airport: Aeropuerto;
}>();

// Espera antes de pedir: pasar el cursor por encima no dispara lecturas.
const { datos } = useIndicadoresAeropuerto(() => props.airport.id, { esperaMs: 250 });

// Coordenadas geográficas estándar SRID 4326 (WGS 84): [lon, lat]
const formattedCoordinates = computed(() => formatearCoordenadas(props.airport.coordenadas, 4));
</script>

<template>
  <div class="flex flex-col gap-2">
    <!-- Header: Código IATA y Código OACI -->
    <div class="flex items-center justify-between border-b border-border-subtle/60 pb-1.5 gap-2">
      <div class="flex items-baseline gap-1.5 font-mono">
        <span class="text-base font-bold text-primary tracking-tight">{{ airport.iata }}</span>
        <span v-if="airport.icao" class="text-xs text-text-muted font-normal">
          ({{ airport.icao }})
        </span>
      </div>
    </div>

    <!-- Nombre y Ubicación -->
    <div class="flex flex-col gap-0.5">
      <p class="text-xs font-semibold text-text-main leading-snug line-clamp-2" :title="airport.nombre">
        {{ airport.nombre }}
      </p>
      <p class="text-2xs text-text-muted flex items-center gap-1">
        <UIcon name="i-lucide-map-pin" class="w-3 h-3 text-text-dim shrink-0" />
        <span class="truncate">{{ airport.ciudad }}, {{ countryName(airport.pais, airport.codigoIsoPais) }}</span>
      </p>
    </div>

    <!-- Coordenadas Geográficas SRID 4326 -->
    <div class="flex items-center justify-between text-3xs font-mono tabular-nums text-text-dim pt-1 border-t border-border-subtle/40">
      <span class="text-text-dim/80 uppercase tracking-wider text-4xs">SRID 4326:</span>
      <span class="font-medium text-text-muted">{{ formattedCoordinates }}</span>
    </div>

    <dl
      v-if="datos?.puntualidad || datos?.actividad"
      class="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 pt-1.5 border-t border-border-subtle/40 text-2xs text-text-muted"
      data-testid="indicadores-aeropuerto"
    >
      <template v-if="datos.puntualidad">
        <dt>Llegadas puntuales · hasta {{ datos.puntualidad.hasta }}</dt>
        <dd class="text-right tabular-nums text-text-main">{{ textoPuntualidad(datos.puntualidad.semanal) }}</dd>
      </template>
      <template v-if="datos.actividad">
        <dt>Despegues · {{ datos.actividad.periodo }}</dt>
        <dd class="text-right tabular-nums text-text-main">{{ formatearCantidad(datos.actividad.despegues) }}</dd>
      </template>
    </dl>

    <!-- Contador de Conexiones Directas -->
    <div
      v-if="airport.cantidadConexiones !== undefined && airport.cantidadConexiones !== null"
      class="pt-1.5 border-t border-border-subtle/40 flex items-center justify-between text-2xs font-mono text-text-dim"
    >
      <span class="flex items-center gap-1 text-text-muted">
        <UIcon name="i-lucide-route" class="w-3.5 h-3.5 text-primary/70 shrink-0" />
        <span>Conexiones directas:</span>
      </span>
      <span class="font-mono tabular-nums font-bold text-primary text-xs">
        {{ airport.cantidadConexiones }}
      </span>
    </div>
  </div>
</template>
