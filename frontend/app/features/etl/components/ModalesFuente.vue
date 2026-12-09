<script setup lang="ts">
import type { UnwrapNestedRefs } from "vue";
import type { useServiciosPagina } from "../composables/useServiciosPagina";
import EtlDiscardedModal from "./EtlDiscardedModal.vue";
import EtlPipelineWizardModal from "./EtlPipelineWizardModal.vue";
import EtlTriggerModal from "./EtlTriggerModal.vue";
import EtlCategoriaServicio from "./EtlCategoriaServicio.vue";
import EtlOperationsModal from "./EtlOperationsModal.vue";

/** Diálogos de gestión de una fuente; los comparten Cargas y la ficha. */
const props = defineProps<{ pagina: UnwrapNestedRefs<ReturnType<typeof useServiciosPagina>>; eligiendo?: boolean }>();
const emit = defineEmits<{ "update:eligiendo": [abierto: boolean] }>();
// El objeto es reactivo y compartido con la página: no se reemplaza, se escriben sus campos.
const estado = props.pagina;
function elegirCategoria(categoria: "catalogo" | "operaciones") {
  emit("update:eligiendo", false);
  if (categoria === "catalogo") estado.handleOpenCreate();
  else estado.handleOpenOperation(null);
}
</script>

<template>
  <div>
    <EtlDiscardedModal
      :is-open="!!estado.procesoDescartes"
      :proceso="estado.procesoDescartes"
      :muestras="estado.muestrasDescartes"
      @close="estado.procesoDescartes = null"
    />
    <EtlCategoriaServicio
      :open="eligiendo"
      @close="emit('update:eligiendo', false)"
      @elegir="elegirCategoria"
    />
    <EtlOperationsModal
      v-if="estado.editarOperacion"
      :servicio="estado.pipelineToEdit"
      @close="estado.editarOperacion = false"
    />
    <EtlPipelineWizardModal
      :is-open="estado.isWizardModalOpen"
      :pipeline-to-edit="estado.pipelineToEdit"
      @close="estado.isWizardModalOpen = false"
      @save="estado.handleSavePipeline"
    />

    <ConfirmModal
      v-model:open="estado.isDeleteModalOpen"
      title="Eliminar fuente"
      description="Se eliminan su configuración y sus cargas programadas."
      confirm-label="Eliminar definitivamente"
      confirm-icon="i-lucide-trash-2"
      :loading="estado.eliminando"
      @confirm="estado.handleConfirmDelete"
    >
      <p v-if="estado.pipelineToDelete" class="text-sm">
        ¿Eliminar <strong>{{ estado.pipelineToDelete.nombre }}</strong>?
        <span class="mt-1 block truncate font-mono text-xs text-text-dim">
          {{ estado.pipelineToDelete.conexion?.urlEndpoint || "Sin dirección" }}
        </span>
      </p>
    </ConfirmModal>

    <ConfirmModal
      v-model:open="estado.isPauseModalOpen"
      title="Pausar fuente"
      description="Las cargas programadas se suspenden hasta que la reanudes."
      confirm-label="Pausar"
      confirm-color="warning"
      confirm-icon="i-lucide-pause"
      @confirm="estado.handleConfirmPause"
    >
      <p v-if="estado.pipelineToPause" class="text-sm">¿Pausar <strong>{{ estado.pipelineToPause.nombre }}</strong>?</p>
    </ConfirmModal>

    <ConfirmModal
      v-model:open="estado.isDuplicateModalOpen"
      title="Duplicar fuente"
      description="Se crea una copia con la misma configuración, para modificarla sin tocar la original."
      confirm-label="Duplicar"
      confirm-color="primary"
      confirm-icon="i-lucide-copy"
      @confirm="estado.handleConfirmDuplicate"
    >
      <p v-if="estado.pipelineToDuplicate" class="text-sm">¿Duplicar <strong>{{ estado.pipelineToDuplicate.nombre }}</strong>?</p>
    </ConfirmModal>

    <EtlTriggerModal
      :is-open="estado.isTriggerModalOpen"
      :proceso="estado.pipelineForTrigger"
      :busy="estado.ejecutando"
      :conflicto-activo="estado.conflictoActivo"
      @close="estado.isTriggerModalOpen = false"
      @confirm="estado.handleConfirmTrigger"
    />
  </div>
</template>
