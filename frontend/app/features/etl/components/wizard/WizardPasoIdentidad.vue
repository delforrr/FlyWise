<script setup lang="ts">
import { ENTIDADES_DESTINO, ICONOS_SERVICIO, type FormularioPipeline } from "../../utils/pipelineWizard";
import WizardCampoError from "~/shared/components/servicio/WizardCampoError.vue";

const form = defineModel<FormularioPipeline>("form", { required: true });
defineProps<{ errores: { nombre: string } }>();
</script>

<template>
  <div class="space-y-4">
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div>
        <label for="etl-nombre" class="mb-1 block font-semibold text-text-main">Nombre del Servicio *</label>
        <UInput
          id="etl-nombre"
          v-model="form.nombre"
          placeholder="Ej. Movimientos ANAC mensuales"
          size="sm"
          :color="errores.nombre ? 'error' : undefined"
          class="w-full text-xs"
        />
        <WizardCampoError :mensaje="errores.nombre" />
      </div>
    </div>

    <div>
      <label for="etl-descripcion" class="mb-1 block font-semibold text-text-main">Descripción Operativa</label>
      <UInput
        id="etl-descripcion"
        v-model="form.descripcion"
        placeholder="Finalidad del dataset, cobertura geográfica y origen de los datos..."
        size="sm"
        class="w-full text-xs"
      />
    </div>

    <fieldset>
      <legend class="mb-1.5 block font-semibold text-text-main">Qué datos carga *</legend>
      <URadioGroup
        v-model="form.entidadDestino"
        :items="ENTIDADES_DESTINO"
        value-key="value"
        description-key="descripcion"
        variant="card"
        size="sm"
        :ui="{ fieldset: 'grid grid-cols-1 gap-2.5 sm:grid-cols-3' }"
      />
    </fieldset>

    <fieldset>
      <legend class="mb-1.5 block text-xs font-semibold text-text-muted">Icono de Identificación</legend>
      <div class="flex flex-wrap items-center gap-2">
        <UButton
          v-for="icono in ICONOS_SERVICIO"
          :key="icono"
          :aria-pressed="form.icon === icono"
          :aria-label="icono"
          :icon="icono"
          size="sm"
          :color="form.icon === icono ? 'primary' : 'neutral'"
          :variant="form.icon === icono ? 'soft' : 'outline'"
          @click="form.icon = icono"
        />
      </div>
    </fieldset>
  </div>
</template>
