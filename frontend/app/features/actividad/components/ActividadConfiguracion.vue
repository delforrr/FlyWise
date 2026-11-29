<script setup lang="ts">
import type { Configuracion } from "../types/actividad";

/** El formulario edita la configuración vigente; el padre la persiste al guardar. */
const configuracion = defineModel<Configuracion>({ required: true });
defineProps<{ guardando: boolean }>();
const emit = defineEmits<{ guardar: [] }>();
</script>

<template>
  <form class="mt-3 space-y-4 rounded-lg bg-surface-card p-4 sm:p-5" @submit.prevent="emit('guardar')">
    <div class="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <UFormField label="Ficha anual de ANAC" help="Elegí la ficha del año que vas a importar.">
        <UInput v-model="configuracion.fichaUrl" type="url" required class="w-full" />
      </UFormField>
      <UFormField label="Programación mensual UTC" help="La carga programada consulta el mes anterior.">
        <UInput v-model="configuracion.expresionCron" placeholder="0 4 1 * *" required class="w-full" />
      </UFormField>
    </div>
    <div class="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4">
      <USwitch v-model="configuracion.pausado" label="Pausada" />
      <UButton type="submit" color="neutral" :loading="guardando">Guardar configuración</UButton>
    </div>
  </form>
</template>
