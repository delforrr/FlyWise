<script setup lang="ts">
import { formatearCantidad } from "~/shared/utils/formato";
import type { Ejecucion, Muestra, Revision } from "../types/actividad";

const intento = defineModel<number>("intento", { required: true });
defineProps<{
  ejecuciones: Ejecucion[];
  revisiones: Revision[];
  muestras: Muestra[];
  ejecucionMuestras: Ejecucion | null;
  guardando: boolean;
}>();
const emit = defineEmits<{ "ver-muestras": [ejecucion?: Ejecucion]; reintentar: [ejecucionId: string] }>();

function elegirIntento(valor: number) {
  intento.value = valor;
  emit("ver-muestras");
}
</script>

<template>
  <div
    v-for="job in ejecuciones"
    :key="job.id"
    class="flex flex-wrap items-center gap-3 border-b border-border-subtle py-3 text-sm"
  >
    <span class="flex-1">
      {{ job.instantaneaConfiguracion?.conexion.periodo }} · {{ job.estado }} · Intento {{ job.intento }} ·
      {{ formatearCantidad(job.filasProcesadas) }} procesados / {{ formatearCantidad(job.filasDescartadas) }} descartados
      <span v-if="job.mensajeError" class="block text-error">{{ job.mensajeError }}</span>
    </span>
    <UButton v-if="job.filasDescartadas || job.intento > 1" color="neutral" variant="ghost" @click="emit('ver-muestras', job)">
      Ver descartes
    </UButton>
    <UButton
      v-if="job.estado === 'failed' || job.estado === 'completed'"
      color="neutral"
      variant="outline"
      :disabled="guardando"
      @click="emit('reintentar', job.id)"
    >
      Reintentar
    </UButton>
  </div>
  <UEmpty v-if="!ejecuciones.length" variant="naked" title="Todavía no hay ejecuciones ANAC." />
  <UFormField v-if="ejecucionMuestras" label="Intento de descartes" class="py-3">
    <USelect
      :model-value="intento"
      aria-label="Intento de descartes"
      :items="Array.from({ length: ejecucionMuestras.intento }, (_, index) => index + 1)"
      @update:model-value="elegirIntento"
    />
  </UFormField>
  <ul v-if="muestras.length" class="space-y-2 py-3 text-sm">
    <li v-for="muestra in muestras" :key="muestra.numeroFila">Fila {{ muestra.numeroFila }}: {{ muestra.motivo }}</li>
  </ul>
  <p v-for="revision in revisiones" :key="revision.id" class="py-2 text-sm">
    {{ revision.actualizadoEn }} · {{ revision.estado }}{{ revision.vigente ? " · vigente" : "" }} ·
    {{ formatearCantidad(revision.filasProcesadas) }} movimientos · {{ formatearCantidad(revision.filasDescartadas) }} descartes
    <span v-if="revision.checksum" class="block break-all text-xs text-text-muted">SHA-256 {{ revision.checksum }}</span>
  </p>
  <p class="text-sm text-text-muted">
    Una carga fallida o con descartes conserva la última publicación completa. Las revisiones no se acumulan como movimientos nuevos.
  </p>
</template>
