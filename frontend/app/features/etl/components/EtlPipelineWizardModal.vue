<script setup lang="ts">
import { TOTAL_PASOS, usePipelineWizard } from "../composables/usePipelineWizard";
import type { ProcesoEtl } from "../types/etl";
import WizardPasoConexion from "./wizard/WizardPasoConexion.vue";
import WizardPasoIdentidad from "./wizard/WizardPasoIdentidad.vue";
import WizardPasoMapeo from "./wizard/WizardPasoMapeo.vue";
import WizardPasoProgramacion from "./wizard/WizardPasoProgramacion.vue";
import WizardPasos from "./wizard/WizardPasos.vue";

const props = defineProps<{ isOpen: boolean; pipelineToEdit: ProcesoEtl | null }>();
const emit = defineEmits<{ close: []; save: [data: Partial<ProcesoEtl>] }>();

const {
  form, pasoActual, esArchivo, conexion, errores, camposSinMapear, cargandoDetalle, errorDetalle,
  probando, resultadoPrueba, columnasDetectadas, archivoMuestra, errorMuestra,
  elegirMuestra, probarConexion, aplicarColumnas, irAPaso, siguiente, anterior, servicioParaGuardar,
} = usePipelineWizard(() => props.isOpen, () => props.pipelineToEdit);

function guardar() {
  const servicio = servicioParaGuardar();
  if (servicio) emit("save", servicio);
}
</script>

<template>
  <UModal
    :open="isOpen"
    :title="pipelineToEdit ? `Editar: ${pipelineToEdit.nombre}` : 'Nuevo Servicio de Ingesta ETL'"
    description="Configura la conexión al endpoint, mapeo y parámetros de ejecución asíncrona."
    :ui="{ content: 'max-w-3xl bg-surface-card border border-border-subtle rounded-2xl shadow-2xl' }"
    @update:open="(abierto: boolean) => { if (!abierto) emit('close'); }"
  >
    <template #body>
      <p v-if="cargandoDetalle" role="status">Cargando configuración del pipeline…</p>
      <p v-else-if="errorDetalle" role="alert">{{ errorDetalle }}</p>
      <div v-else class="space-y-6 font-feature-tech text-xs">
        <WizardPasos :paso-actual="pasoActual" :es-archivo="esArchivo" @ir="irAPaso" />
        <WizardPasoIdentidad v-show="pasoActual === 1" v-model:form="form" :errores="errores" />
        <WizardPasoConexion
          v-show="pasoActual === 2"
          v-model:form="form"
          :es-archivo="esArchivo"
          :conexion="conexion"
          :errores="errores"
          :resultado-prueba="resultadoPrueba"
          :probando="probando"
          :archivo-muestra="archivoMuestra"
          :error-muestra="errorMuestra"
          :columnas-detectadas="columnasDetectadas"
          @elegir-muestra="elegirMuestra"
          @probar="probarConexion"
          @aplicar-columnas="aplicarColumnas"
        />
        <WizardPasoMapeo
          v-show="pasoActual === 3"
          v-model:form="form"
          :columnas-detectadas="columnasDetectadas"
          :faltantes="camposSinMapear.map((campo) => campo.label)"
          :mostrar-faltantes="errores.mapeo"
        />
        <WizardPasoProgramacion
          v-show="pasoActual === 4"
          v-model:form="form"
          :es-archivo="esArchivo"
          :mostrar-programacion="pasoActual === 4 && !cargandoDetalle"
          :error-cron="errores.cron"
          :creando="!pipelineToEdit"
        />
      </div>
    </template>

    <template #footer>
      <div class="flex w-full items-center justify-between">
        <UButton variant="outline" color="neutral" size="sm" class="cursor-pointer text-xs font-semibold" @click="emit('close')">
          Cancelar
        </UButton>
        <div v-if="!cargandoDetalle && !errorDetalle" class="flex items-center gap-2">
          <UButton
            v-if="pasoActual > 1"
            variant="outline"
            color="neutral"
            size="sm"
            icon="i-lucide-arrow-left"
            class="cursor-pointer text-xs font-semibold"
            @click="anterior"
          >
            Anterior
          </UButton>
          <UButton
            v-if="pasoActual < TOTAL_PASOS"
            color="primary"
            size="sm"
            trailing-icon="i-lucide-arrow-right"
            class="cursor-pointer text-xs font-semibold text-white"
            @click="siguiente"
          >
            Siguiente Paso
          </UButton>
          <UButton
            v-else
            color="success"
            size="sm"
            icon="i-lucide-check-circle"
            class="cursor-pointer text-xs font-semibold text-white"
            @click="guardar"
          >
            {{ pipelineToEdit ? "Guardar Cambios" : "Crear Servicio" }}
          </UButton>
        </div>
      </div>
    </template>
  </UModal>
</template>
