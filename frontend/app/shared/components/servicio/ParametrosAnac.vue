<script setup lang="ts">
import WizardCampoError from "~/shared/components/servicio/WizardCampoError.vue";

export interface ParametrosAnac {
  fichaUrl: string;
}

const parametros = defineModel<ParametrosAnac>({ required: true });
defineProps<{ errores: Record<string, string> }>();
</script>

<template>
  <div>
    <label for="servicio-ficha" class="mb-1 block font-semibold text-text-main">Ficha anual de ANAC *</label>
    <UInput id="servicio-ficha" v-model="parametros.fichaUrl" type="url" size="sm" class="w-full text-xs" :color="errores.fichaUrl ? 'error' : undefined" />
    <p class="mt-1 text-2xs text-text-muted">Elegí la ficha del año que vas a importar. La carga programada consulta el mes anterior.</p>
    <WizardCampoError :mensaje="errores.fichaUrl ?? ''" />
  </div>
</template>
