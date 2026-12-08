<script setup lang="ts">
import { useServiciosPagina } from "~/features/etl/composables/useServiciosPagina";
import { FILTRO_ENTIDADES } from "~/features/etl/utils/entidadEtl";

import EtlServiceManagementHeader from "~/features/etl/components/EtlServiceManagementHeader.vue";
import EtlServiceTable from "~/features/etl/components/EtlServiceTable.vue";
import EtlPipelineWizardModal from "~/features/etl/components/EtlPipelineWizardModal.vue";
import EtlTriggerModal from "~/features/etl/components/EtlTriggerModal.vue";
import EtlCategoriaServicio from "~/features/etl/components/EtlCategoriaServicio.vue";
import EtlOperationsModal from "~/features/etl/components/EtlOperationsModal.vue";
import EtlServiceHistoryModal from "~/features/etl/components/EtlServiceHistoryModal.vue";
import SourceIdentities from "~/features/catalog/components/SourceIdentities.vue";

const sinVincular = ref(0);


definePageMeta({
  layout: "admin",
});

useSeoMeta({
  title: "FlyWise — Fuentes de datos",
  description:
    "De dónde salen los datos de FlyWise y cuándo se actualizan.",
});

const {
  filteredServices, serviceStats, catalogosPausados, selectedEntityFilter, selectedSourceTypeFilter, searchQuery, handleResumeAll, pipelineToDuplicate, isDuplicateModalOpen, handleOpenDuplicate, handleConfirmDuplicate,
  isWizardModalOpen, pipelineToEdit, editarOperacion, servicioHistorial, ejecutando, conflictoActivo,
  isDeleteModalOpen, pipelineToDelete, eliminando, isPauseModalOpen, pipelineToPause, isTriggerModalOpen, pipelineForTrigger,
  handleSyncAll, handlePauseAll, handleOpenCreate, handleOpenOperation, handleOpenEdit, handleOpenDelete,
  handleToggleStatus, handleConfirmPause, handleOpenTrigger, handleSavePipeline, handleConfirmDelete, handleConfirmTrigger,
  limpiarFiltros, cargado, errorCarga, reintentarCarga,
} = useServiciosPagina();

/** El alta empieza eligiendo la categoría: catálogo (asistente) u OTP-15 (servicio de operaciones). */
const eligiendoCategoria = ref(false);
function elegirCategoria(categoria: "catalogo" | "operaciones") {
  eligiendoCategoria.value = false;
  if (categoria === "catalogo") handleOpenCreate();
  else handleOpenOperation(null);
}
</script>

<template>
  <div class="space-y-6">
    <!-- 1. Cabecera y Resumen de Servicios -->
    <EtlServiceManagementHeader
      :stats="cargado ? serviceStats : undefined"
      :pausados="catalogosPausados"
      @create="eligiendoCategoria = true"
      @sync-all="handleSyncAll"
      @pause-all="handlePauseAll"
      @resume-all="handleResumeAll"
    />

    <UAlert
      v-if="sinVincular"
      color="warning"
      variant="subtle"
      icon="i-lucide-unlink"
      :title="`Hay ${sinVincular} aeropuertos sin vincular`"
      :actions="[{ label: 'Revisar', color: 'neutral', variant: 'outline', to: '#correspondencias-titulo' }]"
    />

    <div class="grid gap-4 rounded-lg bg-surface-card p-4 sm:grid-cols-3 sm:p-5">
      <UFormField label="Qué carga">
        <USelect v-model="selectedEntityFilter" class="w-full" :items="FILTRO_ENTIDADES" />
      </UFormField>
      <UFormField label="Origen">
        <USelect
          v-model="selectedSourceTypeFilter" class="w-full" :items="[
          { label: 'Todos', value: 'all' }, { label: 'Incluidas', value: 'system' },
          { label: 'Propias', value: 'custom' },
        ]" />
      </UFormField>
      <UFormField label="Buscar">
        <UInput v-model="searchQuery" icon="i-lucide-search" placeholder="Nombre o dirección" class="w-full" />
      </UFormField>
    </div>

    <UAlert
      v-if="errorCarga"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="No se pudieron consultar las fuentes"
      :description="errorCarga"
      :actions="[{ label: 'Reintentar', color: 'neutral', variant: 'outline', onClick: () => void reintentarCarga() }]"
    />

    <div v-if="!cargado && !errorCarga" class="space-y-2" role="status" aria-label="Cargando fuentes">
      <USkeleton v-for="fila in 4" :key="fila" class="h-14 w-full" />
    </div>

    <!-- 3. Tabla CRUD de Servicios -->
    <div v-else-if="filteredServices.length > 0">
      <EtlServiceTable
        :services="filteredServices"
        @edit="handleOpenEdit"
        @duplicate="handleOpenDuplicate"
        @delete="handleOpenDelete"
        @toggle-status="handleToggleStatus"
        @trigger-sync="handleOpenTrigger"
        @history="servicioHistorial = $event"
      />
    </div>

    <!-- Estado Vacío -->
    <UEmpty
      v-else-if="cargado"
      icon="i-lucide-database-zap"
      title="No se encontraron fuentes"
      description="Ninguna coincide con los filtros."
      variant="naked"
      class="p-12 text-center rounded-2xl border border-border-subtle bg-surface-card"
    >
      <template #actions>
        <UButton
          size="xs"
          variant="outline"
          color="primary"
          icon="i-lucide-refresh-cw"
          class="cursor-pointer"
          @click="limpiarFiltros"
        >
          Limpiar Filtros
        </UButton>
      </template>
    </UEmpty>

    <!-- Códigos de las fuentes sin vínculo con el catálogo -->
    <section aria-labelledby="correspondencias-titulo" class="space-y-3">
      <div>
        <h2 id="correspondencias-titulo" class="text-lg font-semibold">Datos sin vincular</h2>
        <p class="mt-1 text-sm text-text-muted">Aeropuertos o aerolíneas que una carga no reconoció. Indicá a cuál corresponden. Los códigos de BTS se vinculan en Indicadores.</p>
      </div>
      <SourceIdentities @pendientes="sinVincular = $event" />
    </section>

    <!-- Modales Operativos -->
    <EtlCategoriaServicio
      :open="eligiendoCategoria"
      @close="eligiendoCategoria = false"
      @elegir="elegirCategoria"
    />
    <EtlOperationsModal
      v-if="editarOperacion"
      :servicio="pipelineToEdit"
      @close="editarOperacion = false"
    />
    <EtlServiceHistoryModal
      v-if="servicioHistorial"
      :key="servicioHistorial.id"
      :servicio="servicioHistorial"
      @close="servicioHistorial = null"
    />
    <EtlPipelineWizardModal
      :is-open="isWizardModalOpen"
      :pipeline-to-edit="pipelineToEdit"
      @close="isWizardModalOpen = false"
      @save="handleSavePipeline"
    />

    <ConfirmModal
      v-model:open="isDeleteModalOpen"
      title="Eliminar fuente"
      description="Se eliminan su configuración y sus cargas programadas."
      confirm-label="Eliminar definitivamente"
      confirm-icon="i-lucide-trash-2"
      :loading="eliminando"
      @confirm="handleConfirmDelete"
    >
      <p v-if="pipelineToDelete" class="text-sm">
        ¿Eliminar <strong>{{ pipelineToDelete.nombre }}</strong>?
        <span class="mt-1 block truncate font-mono text-xs text-text-dim">
          {{ pipelineToDelete.conexion?.urlEndpoint || "Sin dirección" }}
        </span>
      </p>
    </ConfirmModal>

    <ConfirmModal
      v-model:open="isPauseModalOpen"
      title="Pausar fuente"
      description="Las cargas programadas se suspenden hasta que la reanudes."
      confirm-label="Pausar"
      confirm-color="warning"
      confirm-icon="i-lucide-pause"
      @confirm="handleConfirmPause"
    >
      <p v-if="pipelineToPause" class="text-sm">
        ¿Pausar <strong>{{ pipelineToPause.nombre }}</strong>
        <span v-if="pipelineToPause.entidadDestino">({{ pipelineToPause.entidadDestino }})</span>?
      </p>
    </ConfirmModal>

    <ConfirmModal
      v-model:open="isDuplicateModalOpen"
      title="Duplicar fuente"
      description="Se crea una copia con la misma configuración, para modificarla sin tocar la original."
      confirm-label="Duplicar"
      confirm-color="primary"
      confirm-icon="i-lucide-copy"
      @confirm="handleConfirmDuplicate"
    >
      <p v-if="pipelineToDuplicate" class="text-sm">¿Duplicar <strong>{{ pipelineToDuplicate.nombre }}</strong>?</p>
    </ConfirmModal>

    <EtlTriggerModal
      :is-open="isTriggerModalOpen"
      :proceso="pipelineForTrigger"
      :busy="ejecutando"
      :conflicto-activo="conflictoActivo"
      @close="isTriggerModalOpen = false"
      @confirm="handleConfirmTrigger"
    />
  </div>
</template>
