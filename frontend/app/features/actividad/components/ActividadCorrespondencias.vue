<script setup lang="ts">
import { LIMITE_ACTIVIDAD } from "../services/actividadService";
import type { Identidad } from "../types/actividad";

const seleccionadas = defineModel<Record<string, string>>("seleccionadas", { required: true });
const termino = defineModel<string>("termino", { required: true });
defineProps<{
  identidades: Identidad[];
  opciones: { label: string; value: string }[];
  buscando: boolean;
  pagina: number;
  cargando: boolean;
  guardando: boolean;
}>();
const emit = defineEmits<{ vincular: [codigo: string]; pagina: [delta: number] }>();
</script>

<template>
  <p class="my-3 text-sm text-text-muted">
    Los códigos FAA/OACI se conservan como los publica ANAC. La vinculación es explícita; no se equiparan a códigos IATA.
  </p>
  <div v-for="identidad in identidades" :key="identidad.codigo" class="flex flex-wrap items-center gap-3 border-b border-border-subtle py-3">
    <span class="min-w-32 text-sm">{{ identidad.codigo }} · {{ identidad.nombre ?? "Sin vincular" }}</span>
    <USelectMenu
      v-model="seleccionadas[identidad.codigo]"
      v-model:search-term="termino"
      :items="opciones"
      :loading="buscando"
      ignore-filter
      value-key="value"
      placeholder="Buscar aeropuerto para vincular"
      class="w-full sm:w-80"
    >
      <template #empty>
        <span class="text-sm text-text-muted">Sin coincidencias. Probá con otro código o nombre.</span>
      </template>
    </USelectMenu>
    <UButton color="neutral" :disabled="!seleccionadas[identidad.codigo] || guardando" @click="emit('vincular', identidad.codigo)">
      Vincular
    </UButton>
  </div>
  <!-- El backend no informa el total: hay más páginas mientras llegue una completa. -->
  <div class="mt-3 flex justify-end gap-3">
    <UButton color="neutral" variant="ghost" :disabled="pagina === 1 || cargando" @click="emit('pagina', -1)">Anteriores</UButton>
    <span class="self-center text-sm">Página {{ pagina }}</span>
    <UButton color="neutral" variant="ghost" :disabled="identidades.length < LIMITE_ACTIVIDAD || cargando" @click="emit('pagina', 1)">
      Siguientes
    </UButton>
  </div>
</template>
