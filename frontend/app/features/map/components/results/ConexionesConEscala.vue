<script setup lang="ts">
import { nombreMes } from "~/shared/utils/mesObservado";
import { formatearPorcentaje, formatearDistancia } from "~/shared/utils/formato";
import { useConexionesEscala, type ParEscalas } from "../../composables/useConexionesEscala";
import { PRESENTACION_NIVEL, tieneResultado } from "~/shared/utils/nivelOtp";
import type { TramoEscala } from "../../types/map";

const props = defineProps<ParEscalas & { origenIata?: string | null; destinoIata?: string | null }>();
const { resultado, estado, reintentar } = useConexionesEscala(() => props);

const textoTramo = (tramo: TramoEscala) =>
  tramo.otp15 === null ? "sin datos" : formatearPorcentaje(tramo.otp15);
const claseTramo = (tramo: TramoEscala) =>
  tieneResultado(tramo.nivel) ? PRESENTACION_NIVEL[tramo.nivel].texto : "text-text-dim";
</script>

<template>
  <section class="flex flex-col gap-2" aria-labelledby="titulo-escalas" data-testid="conexiones-escala">
    <h3 id="titulo-escalas" class="text-sm font-semibold text-text-main">Alternativas con una escala</h3>
    <p v-if="estado === 'pending'" role="status" class="flex items-center gap-2 text-xs text-text-muted">
      <UIcon name="i-lucide-loader-circle" class="size-4 motion-safe:animate-spin text-primary" aria-hidden="true" />
      Buscando conexiones…
    </p>
    <div v-else-if="estado === 'error'" role="alert" class="flex flex-wrap items-center gap-2 text-xs text-error">
      No se pudieron consultar las conexiones con escala.
      <UButton size="xs" color="neutral" variant="outline" icon="i-lucide-rotate-cw" @click="reintentar">Reintentar</UButton>
    </div>
    <p v-else-if="!resultado?.conexiones.length" class="text-xs text-text-muted">
      No hay conexiones con una escala y vuelo directo en ambos tramos.
    </p>
    <template v-else>
      <ul class="flex flex-col gap-1.5">
        <li
          v-for="conexion in resultado.conexiones" :key="conexion.escala.id"
          class="flex items-center gap-2 rounded-xl border border-border-subtle/50 bg-surface-base/50 px-3 py-2 text-xs"
        >
          <span class="flex-1 min-w-0">
            <span class="block font-mono font-semibold text-text-main">
              {{ origenIata ?? "Origen" }} → {{ conexion.escala.iata ?? conexion.escala.nombre }} → {{ destinoIata ?? "Destino" }}
            </span>
            <span class="block text-3xs text-text-muted wrap-break-word">
              Escala en {{ conexion.escala.ciudad ?? conexion.escala.nombre }}, {{ conexion.escala.pais }} · {{ formatearDistancia(conexion.distanciaKm) }}
            </span>
            <span class="block font-mono text-3xs text-text-dim">
              Tramos: <span :class="claseTramo(conexion.tramos[0])">{{ textoTramo(conexion.tramos[0]) }}</span>
              · <span :class="claseTramo(conexion.tramos[1])">{{ textoTramo(conexion.tramos[1]) }}</span>
            </span>
          </span>
          <span
            v-if="conexion.otp15Combinado !== null"
            class="shrink-0 font-mono text-xs font-bold tabular-nums text-text-main"
            :aria-label="`Puntualidad combinada aproximada ${formatearPorcentaje(conexion.otp15Combinado)}`"
          >≈{{ formatearPorcentaje(conexion.otp15Combinado) }}</span>
          <span v-else class="shrink-0 font-mono text-3xs text-text-dim">Sin datos</span>
        </li>
      </ul>
      <p class="text-3xs text-text-dim">
        Puntualidad combinada aproximada{{ resultado.periodo ? ` (${nombreMes(resultado.periodo).toLowerCase()})` : "" }}: producto de la puntualidad de cada tramo;
        no contempla el tiempo de conexión.
      </p>
    </template>
  </section>
</template>
