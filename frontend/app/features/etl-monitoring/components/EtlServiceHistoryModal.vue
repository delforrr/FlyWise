<script setup lang="ts">
import { computed, onMounted, onScopeDispose, ref } from 'vue';
import { useEtlData } from '../composables/useEtlData';
import type { EtlJobRecord, ProcesoEtl } from '../types/etl';

const props = defineProps<{ servicio: ProcesoEtl }>();
const emit = defineEmits<{ close: [] }>();
const { request } = useEtlData();
const trabajos = ref<EtlJobRecord[]>([]);
const omitidos = ref<{ id: string; periodo: string; ejecucionActivaId: string }[]>([]);
const cargando = ref(false);
const cargado = ref(false);
const error = ref(false);
const controller = new AbortController();
const { signal } = controller;
let timer: ReturnType<typeof setTimeout> | undefined;
const estados: Record<EtlJobRecord['estado'], string> = {
  pending: 'En cola',
  running: 'En curso',
  completed: 'Completada',
  failed: 'Fallida',
};
const titulo = computed(() => `Historial de ${props.servicio.nombre}`);
const reintentando = ref<string>();
/** Se reintenta una ejecución fallida o completada con descartes; el backend valida el resto. */
const reintentable = (trabajo: EtlJobRecord) =>
  trabajo.estado === 'failed' || (trabajo.estado === 'completed' && trabajo.filasDescartadas > 0);

async function reintentar(trabajo: EtlJobRecord) {
  reintentando.value = trabajo.id;
  try {
    // Un fallo se informa con el aviso compartido de useBackendRequest.
    await request(`/etl/ejecuciones/${trabajo.id}/reintentar`, { method: 'POST' });
    await cargar();
  } catch { /* aviso ya mostrado */ }
  finally { reintentando.value = undefined; }
}

async function cargar() {
  if (cargando.value || signal.aborted) return;
  clearTimeout(timer);
  cargando.value = true;
  try {
    const base = `/etl/procesos/${props.servicio.id}`;
    const [historial, omisiones] = await Promise.all([
      request<EtlJobRecord[]>(`${base}/historial`, { signal }),
      props.servicio.operacion
        ? request<typeof omitidos.value>(`${base}/disparos-omitidos`, { signal })
        : [],
    ]);
    if (signal.aborted) return;
    trabajos.value = historial;
    omitidos.value = omisiones;
    cargado.value = true;
    error.value = false;
  } catch {
    if (!signal.aborted) error.value = true;
  } finally {
    cargando.value = false;
    if (!signal.aborted) timer = setTimeout(cargar, 5000);
  }
}

onMounted(cargar);
onScopeDispose(() => {
  controller.abort();
  clearTimeout(timer);
});
</script>

<template>
  <UModal :open="true" :title="titulo" @update:open="open => { if (!open) emit('close') }">
    <template #body>
      <p v-if="cargando && !cargado && !error" role="status">Cargando historial…</p>
      <p v-if="error" role="alert">No se pudo actualizar el historial.</p>
      <p v-if="cargado && !trabajos.length">Sin ejecuciones.</p>
      <ul v-if="trabajos.length" class="divide-y divide-border-subtle">
        <li v-for="trabajo in trabajos" :key="trabajo.id" class="space-y-1 break-words py-2 text-sm">
          <p><strong role="status">{{ trabajo.fuente }} · {{ estados[trabajo.estado] }}</strong></p>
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
            <p class="text-muted">Ejecución activa: {{ disparo.ejecucionActivaId }}</p>
          </li>
        </ul>
      </section>
    </template>
    <template #footer>
      <UButton color="neutral" variant="outline" :loading="cargando" @click="cargar">Actualizar</UButton>
    </template>
  </UModal>
</template>
