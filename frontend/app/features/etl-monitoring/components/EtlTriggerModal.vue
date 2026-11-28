<script setup lang="ts">
import { ref, watch } from 'vue';
import { triggerSyncSchema } from '../schemas/pipelineSchemas';
import EtlCambiosFuente from './EtlCambiosFuente.vue';
import type { PoblacionOperacion, ProcesoEtl, TriggerSyncOptions } from '../types/etl';

const props = defineProps<{
  isOpen: boolean; proceso: ProcesoEtl | null; busy?: boolean; conflictoActivo?: string;
}>();
const emit = defineEmits<{ close: []; confirm: [options: TriggerSyncOptions] }>();
const autorizadas = ref<PoblacionOperacion[]>([]);
watch(() => [props.isOpen, props.proceso?.id] as const, () => {
  autorizadas.value = [];
});

function confirm() {
  const result = triggerSyncSchema.safeParse({ procesoId: props.proceso?.id });
  if (result.success) {
    emit('confirm', {
      ...result.data,
      ...(autorizadas.value.length && { autorizarCambioFuente: autorizadas.value }),
    });
  }
}
</script>

<template>
  <UModal :open="isOpen" :title="`Sincronizar ${proceso?.nombre ?? ''}`" @update:open="val => { if (!val) emit('close') }">
    <template #body>
      <div v-if="proceso?.operacion" class="space-y-3">
        <p v-if="proceso.operacion.periodo" class="text-sm text-text-muted">Carga de {{ proceso.operacion.proveedor }} para {{ proceso.operacion.periodo }}.</p>
        <p v-else class="text-sm text-text-muted">{{ proceso.operacion.proveedor }} todavía no tiene un período configurado.</p>
        <EtlCambiosFuente v-if="isOpen" :key="proceso.id" v-model="autorizadas" :proceso-id="proceso.id" :proveedor="proceso.operacion.proveedor" />
      </div>
      <p v-else class="text-sm text-text-muted">La ejecución usará el mapeo y tamaño de lote guardados. Los errores quedarán en el historial.</p>
      <p v-if="conflictoActivo" role="alert" class="mt-2 break-words text-error">Ingesta activa {{ conflictoActivo }}</p>
    </template>
    <template #footer>
      <UButton color="neutral" variant="outline" @click="emit('close')">Cancelar</UButton>
      <UButton :disabled="!proceso || proceso.estado === 'running' || proceso.pausado"
        :loading="busy" @click="confirm">Ejecutar sincronización</UButton>
    </template>
  </UModal>
</template>
