<script setup lang="ts">
import ConfirmModal from "~/shared/components/feedback/ConfirmModal.vue";
import type { ProcesoEtl } from "../types/etl";

const props = defineProps<{ isOpen: boolean; proceso: ProcesoEtl | null }>();
const emit = defineEmits<{ close: []; confirm: [id: string] }>();

const abierto = computed({
  get: () => props.isOpen && !!props.proceso,
  set: (valor: boolean) => { if (!valor) emit("close"); },
});
function confirmar() {
  if (!props.proceso) return;
  emit("confirm", props.proceso.id);
  emit("close");
}
</script>

<template>
  <ConfirmModal
    v-model:open="abierto"
    title="Eliminar Servicio de Ingesta"
    description="Esta acción removerá el proceso y sus configuraciones de conexión."
    confirm-label="Eliminar Definitivamente"
    confirm-color="error"
    confirm-icon="i-lucide-trash-2"
    :ui="{ content: 'max-w-md bg-surface-card border border-border-subtle rounded-2xl shadow-2xl' }"
    @confirm="confirmar"
  >
    <div v-if="proceso" class="space-y-3.5 text-xs">
      <div
        class="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-start gap-3 text-rose-600 dark:text-rose-400"
      >
        <UIcon
          name="i-lucide-alert-triangle"
          class="w-5 h-5 shrink-0 mt-0.5"
        />
        <div class="space-y-1">
          <span class="font-bold block">
            ¿Estás seguro de que deseas eliminar este servicio?
          </span>
          <p class="text-2xs leading-relaxed text-text-muted">
            Se eliminará la configuración del proceso
            <strong class="text-text-main font-semibold">"{{ proceso.nombre }}"</strong>
            y se cancelarán las tareas programadas en BullMQ asociadas a esta fuente.
          </p>
        </div>
      </div>

      <div
        class="p-2.5 rounded-lg bg-surface-accent border border-border-subtle font-mono text-2xs text-text-dim truncate"
      >
        Endpoint: {{ proceso.conexion?.urlEndpoint || "Sin endpoint registrado" }}
      </div>
  </div>
  </ConfirmModal>
</template>
