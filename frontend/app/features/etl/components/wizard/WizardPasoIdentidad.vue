<script setup lang="ts">
import { ENTIDADES_DESTINO, ICONOS_SERVICIO, type FormularioPipeline } from "../../utils/pipelineWizard";
import WizardCampoError from "./WizardCampoError.vue";

const form = defineModel<FormularioPipeline>("form", { required: true });
defineProps<{ errores: { nombre: string; nombreConjunto: string } }>();
</script>

<template>
  <div class="space-y-4">
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div>
        <label for="etl-nombre" class="mb-1 block font-semibold text-text-main">Nombre del Servicio *</label>
        <UInput
          id="etl-nombre"
          v-model="form.nombre"
          placeholder="Ej. OpenSky Live Vectors"
          size="sm"
          :color="errores.nombre ? 'error' : undefined"
          class="w-full text-xs"
        />
        <WizardCampoError :mensaje="errores.nombre" />
      </div>
      <div>
        <label for="etl-nombreConjunto" class="mb-1 block font-semibold text-text-main">Nombre del Dataset *</label>
        <UInput
          id="etl-nombreConjunto"
          v-model="form.nombreConjunto"
          placeholder="Ej. OpenSky Network API"
          size="sm"
          :color="errores.nombreConjunto ? 'error' : undefined"
          class="w-full text-xs"
        />
        <WizardCampoError :mensaje="errores.nombreConjunto" />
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
      <legend class="mb-1.5 block font-semibold text-text-main">Entidad de Destino en FlyWise *</legend>
      <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <button
          v-for="opcion in ENTIDADES_DESTINO"
          :key="opcion.value"
          :aria-pressed="form.entidadDestino === opcion.value"
          :disabled="opcion.disabled"
          type="button"
          class="cursor-pointer rounded-xl border p-3 text-left transition-all"
          :class="form.entidadDestino === opcion.value
            ? 'border-primary bg-primary/5 text-primary shadow-xs'
            : 'border-border-subtle bg-surface-card text-text-main hover:border-border-hover'"
          @click="form.entidadDestino = opcion.value"
        >
          <span class="mb-1 block text-xs font-bold">{{ opcion.label }}</span>
          <span class="block text-2xs leading-tight text-text-muted">{{ opcion.descripcion }}</span>
        </button>
      </div>
    </fieldset>

    <fieldset>
      <legend class="mb-1.5 block text-2xs font-semibold text-text-muted">Icono de Identificación</legend>
      <div class="flex flex-wrap items-center gap-2">
        <button
          v-for="icono in ICONOS_SERVICIO"
          :key="icono"
          :aria-pressed="form.icon === icono"
          :aria-label="icono"
          type="button"
          class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border transition-colors"
          :class="form.icon === icono
            ? 'border-primary bg-primary/10 text-primary'
            : 'border-border-subtle bg-surface-card text-text-dim hover:border-border-hover'"
          @click="form.icon = icono"
        >
          <UIcon :name="icono" class="h-4 w-4" />
        </button>
      </div>
    </fieldset>
  </div>
</template>
