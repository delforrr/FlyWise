<script setup lang="ts">
import type { FormularioPipeline } from "../../utils/pipelineWizard";
import EtlSchemaMapper from "../EtlSchemaMapper.vue";

const form = defineModel<FormularioPipeline>("form", { required: true });
defineProps<{ columnasDetectadas: string[]; faltantes: string[]; mostrarFaltantes: boolean }>();
</script>

<template>
  <div class="space-y-4">
    <p v-if="form.proveedor === 'ourairports'" class="text-sm text-text-muted">
      OurAirports utiliza las columnas de su formato oficial. No requiere correspondencias manuales de campos.
    </p>
    <div
      v-if="mostrarFaltantes"
      class="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-600 dark:text-rose-400"
    >
      <UIcon name="i-lucide-alert-triangle" class="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
      <div class="space-y-1">
        <span class="block font-bold text-text-main">Faltan campos obligatorios por mapear</span>
        <p class="text-2xs leading-relaxed text-text-muted">
          Debes mapear una columna de origen para cada uno de los campos requeridos:
          <strong class="font-semibold text-rose-600 dark:text-rose-400">{{ faltantes.join(", ") }}</strong>.
        </p>
      </div>
    </div>
    <EtlSchemaMapper
      v-if="form.proveedor !== 'ourairports'"
      v-model="form.mapeoEsquema"
      :entidad-destino="form.entidadDestino"
      :detected-columns="columnasDetectadas"
    />
  </div>
</template>
