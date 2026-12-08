<script setup lang="ts">
import WizardCampoError from "~/shared/components/servicio/WizardCampoError.vue";

const periodo = defineModel<string>({ required: true });
defineProps<{ error?: string }>();
</script>

<template>
  <div>
    <label for="servicio-periodo" class="mb-1 block font-semibold text-text-main">Mes para carga manual *</label>
    <UInput id="servicio-periodo" v-model="periodo" type="month" size="sm" class="w-full text-xs" :color="error ? 'error' : undefined" />
    <p class="mt-1 text-2xs text-text-muted">Los disparos programados usan el último mes cerrado de su zona horaria.</p>
    <WizardCampoError :mensaje="error ?? ''" />
  </div>
</template>
