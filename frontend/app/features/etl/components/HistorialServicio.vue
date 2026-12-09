<script setup lang="ts">
import { nombreMes } from "~/shared/utils/mesObservado";
import type { EstadoEjecucion, MuestraDescartada } from "~/shared/types/ejecucion";
import { ref } from "vue";
import { reintentable, useHistorialServicio } from "../composables/useHistorialServicio";
import { formatearFechaHora } from "~/shared/utils/formato";
import { resumenFilas } from "../utils/resumenFilas";
import type { EjecucionHistorial, ProcesoEtl } from "../types/etl";
import { useEtlData } from "../composables/useEtlData";
import EtlDiscardedModal from "./EtlDiscardedModal.vue";

const props = defineProps<{ servicio: ProcesoEtl }>();
const { trabajos, omitidos, cargando, cargado, error, reintentando, cargar, reintentar, registros, verRegistro } = useHistorialServicio(props.servicio);
const estados: Record<EstadoEjecucion, string> = {
  pending: "En cola",
  running: "En curso",
  ready: "Publicando",
  completed: "Completada",
  failed: "Fallida",
};
const duracion = (ms: number | null) => {
  if (ms === null) return "";
  const segundos = Math.max(1, Math.round(ms / 1000));
  return segundos < 60 ? ` · ${segundos} s` : ` · ${Math.floor(segundos / 60)} min ${segundos % 60} s`;
};

const { loadSamples } = useEtlData();
const toast = useToast();
const descartes = ref<{ proceso: ProcesoEtl; muestras: MuestraDescartada[] } | null>(null);
async function verDescartes(trabajo: EjecucionHistorial) {
  const proceso = { ...props.servicio, latestJobId: trabajo.id, intento: trabajo.intento };
  try {
    descartes.value = { proceso, muestras: await loadSamples(proceso) };
  } catch {
    toast.add({ title: "No se pudieron cargar las filas descartadas", color: "error" });
  }
}
</script>

<template>
  <section class="space-y-3" :aria-label="`Historial de ${servicio.nombre}`">
    <div class="flex justify-end">
      <UButton size="sm" color="neutral" variant="ghost" icon="i-lucide-refresh-cw" :loading="cargando" @click="cargar">Actualizar</UButton>
    </div>
      <p v-if="cargando && !cargado && !error" role="status">Cargando historial…</p>
      <p v-if="error" role="alert">No se pudo actualizar el historial.</p>
      <p v-if="cargado && !trabajos.length">Sin ejecuciones.</p>
      <ul v-if="trabajos.length" class="divide-y divide-border-subtle">
        <li v-for="trabajo in trabajos" :key="trabajo.id" class="space-y-1 break-words py-2 text-sm">
          <p><strong role="status">{{ trabajo.proveedor }} · {{ estados[trabajo.estado] }}</strong></p>
          <p class="text-text-muted">{{ formatearFechaHora(trabajo.iniciadoEn) }}{{ duracion(trabajo.durationMs) }}</p>
          <p>{{ resumenFilas(trabajo.filasProcesadas, trabajo.filasDescartadas, trabajo.filasExcluidas) }}</p>
          <p v-if="trabajo.mensajeError" class="text-error">{{ trabajo.mensajeError }}</p>
          <UProgress v-if="trabajo.estado === 'running'" :model-value="trabajo.progresoPercent ?? null" size="xs" aria-label="Avance de la carga" />
          <ul v-if="registros[trabajo.id]" class="space-y-0.5 border-l border-border-subtle pl-3 text-xs text-text-muted" aria-label="Registro de la carga">
            <li v-for="evento in registros[trabajo.id]" :key="evento.id" :class="{ 'text-error': evento.nivel === 'error', 'text-warning': evento.nivel === 'warn' }">
              <span class="tabular-nums">{{ formatearFechaHora(evento.creadoEn) }}</span> {{ evento.mensaje }}
            </li>
          </ul>
          <UButton v-else size="sm" color="neutral" variant="ghost" icon="i-lucide-list" @click="verRegistro(trabajo.id)">Ver registro</UButton>
          <UButton
            v-if="reintentable(trabajo)"
            size="sm"
            color="neutral"
            variant="outline"
            icon="i-lucide-rotate-cw"
            :loading="reintentando === trabajo.id"
            :disabled="!!reintentando"
            @click="reintentar(trabajo)"
          >
            Reintentar
          </UButton>
          <UButton v-if="trabajo.filasDescartadas > 0" icon="i-lucide-file-text" size="sm" color="neutral" variant="outline" @click="verDescartes(trabajo)">
            Ver descartes
          </UButton>
        </li>
      </ul>
      <section v-if="omitidos.length" class="mt-4 space-y-2">
        <h3 class="text-sm font-semibold">Cargas programadas que se saltearon</h3>
        <ul class="divide-y divide-border-subtle">
          <li v-for="disparo in omitidos" :key="disparo.id" class="space-y-1 break-words py-2 text-sm">
            <p>{{ nombreMes(disparo.periodo) }} · Había otra carga en curso</p>
          </li>
        </ul>
      </section>
      <EtlDiscardedModal
        :is-open="!!descartes"
        :proceso="descartes?.proceso ?? null"
        :muestras="descartes?.muestras ?? []"
        @close="descartes = null"
      />
  </section>
</template>
