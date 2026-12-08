<script setup lang="ts">
import { computed } from "vue";
import WizardPasos, { type PasoWizard } from "~/shared/components/servicio/WizardPasos.vue";

/**
 * Carcasa común de los asistentes de configuración de servicios: modal, indicador de pasos
 * y botones Anterior / Siguiente / Guardar. El contenido de cada paso va en el slot.
 */
const props = withDefaults(defineProps<{
  open?: boolean;
  title: string;
  description: string;
  pasos: readonly PasoWizard[];
  pasoActual: number;
  textoGuardar: string;
  guardando?: boolean;
  cargando?: boolean;
  textoCargando?: string;
  errorCarga?: string;
}>(), { open: true, guardando: false, cargando: false, textoCargando: "Cargando configuración…", errorCarga: "" });
const emit = defineEmits<{
  close: [];
  ir: [paso: number];
  anterior: [];
  siguiente: [];
  guardar: [];
}>();

const esUltimo = computed(() => props.pasoActual >= props.pasos.length);
const listo = computed(() => !props.cargando && !props.errorCarga);
</script>

<template>
  <UModal
    :open="open"
    :title="title"
    :description="description"
    :ui="{ content: 'max-w-3xl bg-surface-card border border-border-subtle rounded-2xl shadow-2xl' }"
    @update:open="(abierto: boolean) => { if (!abierto) emit('close'); }"
  >
    <template #body>
      <p v-if="cargando" role="status">{{ textoCargando }}</p>
      <p v-else-if="errorCarga" role="alert">{{ errorCarga }}</p>
      <div v-else class="space-y-6 font-feature-tech text-xs">
        <WizardPasos :pasos="pasos" :paso-actual="pasoActual" @ir="emit('ir', $event)" />
        <slot />
      </div>
    </template>

    <template #footer>
      <div class="flex w-full items-center justify-between">
        <UButton variant="outline" color="neutral" size="sm" class="cursor-pointer text-xs font-semibold" @click="emit('close')">
          Cancelar
        </UButton>
        <div v-if="listo" class="flex items-center gap-2">
          <UButton
            v-if="pasoActual > 1"
            variant="outline"
            color="neutral"
            size="sm"
            icon="i-lucide-arrow-left"
            class="cursor-pointer text-xs font-semibold"
            @click="emit('anterior')"
          >
            Anterior
          </UButton>
          <UButton
            v-if="!esUltimo"
            color="primary"
            size="sm"
            trailing-icon="i-lucide-arrow-right"
            class="cursor-pointer text-xs font-semibold text-white"
            @click="emit('siguiente')"
          >
            Siguiente Paso
          </UButton>
          <UButton
            v-else
            color="success"
            size="sm"
            icon="i-lucide-check-circle"
            :loading="guardando"
            class="cursor-pointer text-xs font-semibold text-white"
            @click="emit('guardar')"
          >
            {{ textoGuardar }}
          </UButton>
        </div>
      </div>
    </template>
  </UModal>
</template>
