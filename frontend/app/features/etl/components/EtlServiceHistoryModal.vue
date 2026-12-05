<script setup lang="ts">
import type { EstadoEjecucion } from "~/shared/types/ejecucion";
import { computed } from "vue";
import { reintentable, useHistorialServicio } from "../composables/useHistorialServicio";
import type { ProcesoEtl } from "../types/etl";

const props = defineProps<{ servicio: ProcesoEtl }>();
const emit = defineEmits<{ close: [] }>();
const { trabajos, omitidos, cargando, cargado, error, reintentando, cargar, reintentar } = useHistorialServicio(props.servicio);
const estados: Record<EstadoEjecucion, string> = {
  pending: "En cola",
  running: "En curso",
  ready: "Publicando",
  completed: "Completada",
  failed: "Fallida",
};
const titulo = computed(() => `Historial de ${props.servicio.nombre}`);
</script>

<template>
  <UModal :open="true" :title="titulo" @update:open="open => { if (!open) emit('close') }">
    <template #body>
      <p v-if="cargando && !cargado && !error" role="status">Cargando historial…</p>
      <p v-if="error" role="alert">No se pudo actualizar el historial.</p>
      <p v-if="cargado && !trabajos.length">Sin ejecuciones.</p>
      <ul v-if="trabajos.length" class="divide-y divide-border-subtle">
        <li v-for="trabajo in trabajos" :key="trabajo.id" class="space-y-1 break-words py-2 text-sm">
          <p><strong role="status">{{ trabajo.proveedor }} · {{ estados[trabajo.estado] }}</strong></p>
          <p>{{ trabajo.id }}</p>
          <p>{{ trabajo.filasProcesadas }} procesadas · {{ trabajo.filasDescartadas }} descartadas</p>
          <p v-if="trabajo.mensajeError" class="text-error">{{ trabajo.mensajeError }}</p>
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
        </li>
      </ul>
      <section v-if="omitidos.length" class="mt-4 space-y-2">
        <h3 class="text-sm font-semibold">Disparos omitidos</h3>
        <ul class="divide-y divide-border-subtle">
          <li v-for="disparo in omitidos" :key="disparo.id" class="space-y-1 break-words py-2 text-sm">
            <p>{{ disparo.periodo }} · Cupo de operaciones ocupado</p>
            <p class="text-text-muted">Ejecución activa: {{ disparo.ejecucionActivaId }}</p>
          </li>
        </ul>
      </section>
    </template>
    <template #footer>
      <UButton color="neutral" variant="outline" :loading="cargando" @click="cargar">Actualizar</UButton>
    </template>
  </UModal>
</template>
