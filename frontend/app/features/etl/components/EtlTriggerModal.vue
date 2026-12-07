<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { triggerSyncSchema } from '../schemas/pipelineSchemas';
import EtlCambiosFuente from './EtlCambiosFuente.vue';
import EtlOrdenCarga from './EtlOrdenCarga.vue';
import { ORDEN_CARGA } from '../utils/ordenCarga';
import type { PoblacionOperacion, ProcesoEtl, TriggerSyncOptions } from '../types/etl';

const props = defineProps<{
  isOpen: boolean; proceso: ProcesoEtl | null; busy?: boolean; conflictoActivo?: string;
}>();
const emit = defineEmits<{ close: []; confirm: [options: TriggerSyncOptions] }>();
const autorizadas = ref<PoblacionOperacion[]>([]);
/** Un servicio de archivo se ejecuta subiendo el CSV; los demás leen su fuente configurada. */
const esArchivo = computed(() => props.proceso?.conexion?.tipoFuente === 'archivo');
const archivo = ref<File | null>(null);
watch(() => [props.isOpen, props.proceso?.id] as const, () => {
  autorizadas.value = [];
  archivo.value = null;
});

function elegirArchivo(event: Event) {
  archivo.value = (event.target as HTMLInputElement).files?.[0] ?? null;
}

function confirm() {
  const result = triggerSyncSchema.safeParse({ procesoId: props.proceso?.id });
  if (!result.success || (esArchivo.value && !archivo.value)) return;
  emit('confirm', {
    ...result.data,
    ...(autorizadas.value.length && { autorizarCambioFuente: autorizadas.value }),
    ...(esArchivo.value && archivo.value && { archivo: archivo.value }),
  });
}
</script>

<template>
  <UModal :open="isOpen" :title="`${esArchivo ? 'Subir archivo para' : 'Cargar'} ${proceso?.nombre ?? ''}`" @update:open="val => { if (!val) emit('close') }">
    <template #body>
      <EtlOrdenCarga
        v-if="proceso?.entidadDestino && ORDEN_CARGA.includes(proceso.entidadDestino)"
        :actual="proceso.entidadDestino" class="mb-3" />
      <div v-if="proceso?.operacion" class="space-y-3">
        <p v-if="proceso.operacion.periodo" class="text-sm text-text-muted">Carga de {{ proceso.operacion.proveedor }} para {{ proceso.operacion.periodo }}.</p>
        <p v-else class="text-sm text-text-muted">{{ proceso.operacion.proveedor }} todavía no tiene un período configurado.</p>
        <EtlCambiosFuente v-if="isOpen" :key="proceso.id" v-model="autorizadas" :proceso-id="proceso.id" :proveedor="proceso.operacion.proveedor" />
      </div>
      <div v-else-if="esArchivo" class="space-y-2">
        <label for="etl-archivoCarga" class="block text-sm font-semibold text-text-main">Archivo a importar</label>
        <input
          id="etl-archivoCarga" type="file" accept=".csv,.dat,.txt,.tsv" required
          class="block w-full text-sm text-text-main file:mr-3 file:rounded-md file:border file:border-border-subtle file:bg-surface-accent file:px-2.5 file:py-1.5 file:text-sm file:text-text-main"
          @change="elegirArchivo">
        <p class="text-sm text-text-muted">Archivo con las mismas columnas que se configuraron (.csv, .dat, .txt o .tsv). El archivo se borra del servidor cuando la carga termina.</p>
      </div>
      <p v-else class="text-sm text-text-muted">Se van a traer los datos desde la fuente configurada. Podés seguir el resultado en el historial.</p>
      <p v-if="proceso?.pausado" role="status" class="mt-2 text-sm text-warning">Este servicio está pausado. Al ejecutarlo también se reanuda.</p>
      <p v-if="conflictoActivo" role="alert" class="mt-2 text-error">Ya hay una carga en curso para este servicio. Esperá a que termine.</p>
    </template>
    <template #footer>
      <UButton color="neutral" variant="outline" @click="emit('close')">Cancelar</UButton>
      <UButton
        :disabled="!proceso || proceso.estado === 'running' || (esArchivo && !archivo)"
        :loading="busy" @click="confirm">{{ proceso?.pausado ? 'Reanudar y ejecutar' : esArchivo ? 'Subir y ejecutar' : 'Ejecutar carga' }}</UButton>
    </template>
  </UModal>
</template>
