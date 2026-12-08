<script setup lang="ts">
import type { TableColumn } from "@nuxt/ui";
import type { Fuente } from "../types/eurocontrol";
import { NOMBRE_PRODUCTO } from "../utils/presentacionEurocontrol";

defineProps<{ fuentes: Fuente[] }>();
const emit = defineEmits<{ pausar: [fuente: Fuente]; configurar: [fuente: Fuente] }>();

const columnas: TableColumn<Fuente>[] = [
  { id: "fuente", header: "Producto" },
  { id: "programacion", header: "Programación" },
  { id: "acciones", header: "Acciones" },
];
</script>

<template>
  <UTable
    :data="fuentes"
    :columns="columnas"
    caption="Programación mensual por producto"
    class="rounded border border-border-subtle"
    :ui="{ caption: 'p-3 text-left font-medium', base: 'max-sm:table-fixed max-sm:text-xs', th: 'max-sm:px-1.5', td: 'max-sm:px-1.5' }"
  >
    <template #fuente-cell="{ row: { original: fuente } }">{{ NOMBRE_PRODUCTO[fuente.producto] }}</template>
    <template #programacion-cell="{ row: { original: fuente } }">{{ fuente.pausado ? "Pausada" : `${fuente.expresionCron} · ${fuente.zonaHoraria}` }}</template>
    <template #acciones-cell="{ row: { original: fuente } }">
      <div class="flex flex-wrap gap-2">
        <UButton :icon="fuente.pausado ? 'i-lucide-calendar-clock' : 'i-lucide-pause'" color="neutral" variant="outline" @click="emit('pausar', fuente)">
          {{ fuente.pausado ? "Programar" : "Pausar" }}
        </UButton>
        <UButton icon="i-lucide-settings" color="neutral" variant="outline" @click="emit('configurar', fuente)">Configurar</UButton>
      </div>
    </template>
  </UTable>
</template>
