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
import CorrespondenciasBts from "~/features/otp/components/CorrespondenciasBts.vue";

const pestanasCorrespondencias = [
  { label: "Catálogos (OurAirports y OpenFlights)", slot: "catalogos" as const },
  { label: "BTS", slot: "bts" as const },
];

definePageMeta({
  layout: "admin",
});

useSeoMeta({
  title: "FlyWise — Gestión de Servicios y Pipelines ETL",
  description:
    "Catálogo y CRUD de pipelines de ingesta aeronáutica: configuración de endpoints, mapeo y frecuencias de sincronización.",
});

const {
  filteredServices, serviceStats, selectedEntityFilter, selectedSourceTypeFilter, searchQuery, duplicatePipeline,
  isWizardModalOpen, pipelineToEdit, editarOperacion, servicioHistorial, ejecutando, conflictoActivo,
  isDeleteModalOpen, pipelineToDelete, eliminando, isPauseModalOpen, pipelineToPause, isTriggerModalOpen, pipelineForTrigger,
  handleSyncAll, handlePauseAll, handleOpenCreate, handleOpenOperation, handleOpenEdit, handleOpenDelete,
  handleToggleStatus, handleConfirmPause, handleOpenTrigger, handleSavePipeline, handleConfirmDelete, handleConfirmTrigger,
  limpiarFiltros,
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
      :stats="serviceStats"
      @create="eligiendoCategoria = true"
      @sync-all="handleSyncAll"
      @pause-all="handlePauseAll"
    />

    <div class="grid gap-4 rounded-lg bg-surface-card p-4 sm:grid-cols-3 sm:p-5">
      <UFormField label="Entidad">
        <USelect v-model="selectedEntityFilter" class="w-full" :items="FILTRO_ENTIDADES" />
      </UFormField>
      <UFormField label="Origen">
        <USelect
          v-model="selectedSourceTypeFilter" class="w-full" :items="[
          { label: 'Todos', value: 'all' }, { label: 'Del sistema', value: 'system' },
          { label: 'Personalizados', value: 'custom' },
        ]" />
      </UFormField>
      <UFormField label="Buscar">
        <UInput v-model="searchQuery" icon="i-lucide-search" placeholder="Nombre o URL" class="w-full" />
      </UFormField>
    </div>

    <!-- 3. Tabla CRUD de Servicios -->
    <div v-if="filteredServices.length > 0">
      <EtlServiceTable
        :services="filteredServices"
        @edit="handleOpenEdit"
        @duplicate="duplicatePipeline"
        @delete="handleOpenDelete"
        @toggle-status="handleToggleStatus"
        @trigger-sync="handleOpenTrigger"
        @history="servicioHistorial = $event"
      />
    </div>

    <!-- Estado Vacío -->
    <UEmpty
      v-else
      icon="i-lucide-database-zap"
      title="No se encontraron servicios"
      description="Ningún proceso coincide con los filtros de búsqueda aplicados."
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
        <h2 id="correspondencias-titulo" class="text-lg font-semibold">Correspondencias de fuentes</h2>
        <p class="mt-1 text-sm text-text-muted">Códigos que una carga no pudo vincular sola con el catálogo.</p>
      </div>
      <UTabs :items="pestanasCorrespondencias" variant="link" :unmount-on-hide="false">
        <template #catalogos><SourceIdentities class="mt-3" /></template>
        <template #bts><UCard class="mt-3"><CorrespondenciasBts /></UCard></template>
      </UTabs>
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
      title="Eliminar servicio de ingesta"
      description="Se eliminan el proceso, su configuración de conexión y sus tareas programadas."
      confirm-label="Eliminar definitivamente"
      confirm-icon="i-lucide-trash-2"
      :loading="eliminando"
      @confirm="handleConfirmDelete"
    >
      <p v-if="pipelineToDelete" class="text-sm">
        ¿Eliminar <strong>{{ pipelineToDelete.nombre }}</strong>?
        <span class="mt-1 block truncate font-mono text-xs text-text-dim">
          {{ pipelineToDelete.conexion?.urlEndpoint || "Sin endpoint registrado" }}
        </span>
      </p>
    </ConfirmModal>

    <ConfirmModal
      v-model:open="isPauseModalOpen"
      title="Pausar servicio de ingesta"
      description="Las ejecuciones programadas se suspenden hasta que lo reanudes."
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
