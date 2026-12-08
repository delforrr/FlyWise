<script setup lang="ts">
import { ref } from "vue";

const props = defineProps<{ mes: string }>();
const emit = defineEmits<{ cerrar: []; importar: [mes: string] }>();
const periodo = ref(props.mes);
</script>

<template>
  <UModal :open="true" title="Importar un mes de ANAC" description="Propone el siguiente al último publicado." @update:open="(abierto: boolean) => { if (!abierto) emit('cerrar'); }">
    <template #body>
      <form class="space-y-4" aria-label="Importar mes" @submit.prevent="emit('importar', periodo)">
        <UFormField label="Mes UTC" required>
          <UInput v-model="periodo" type="month" required min="1900-01" max="2099-12" class="w-full" />
        </UFormField>
        <div class="flex justify-end gap-2">
          <UButton type="button" color="neutral" variant="ghost" @click="emit('cerrar')">Cancelar</UButton>
          <UButton type="submit" color="neutral" :disabled="!periodo">Importar mes</UButton>
        </div>
      </form>
    </template>
  </UModal>
</template>
