<script setup lang="ts">
import type { TableColumn } from "@nuxt/ui";
import type { AccionFuente } from "../services/eurocontrolService";
import type { Fuente } from "../types/eurocontrol";
import { NOMBRE_PRODUCTO } from "../utils/presentacionEurocontrol";

defineProps<{ fuentes: Fuente[] }>();
const emit = defineEmits<{ accion: [fuente: Fuente, accion: AccionFuente] }>();

const columnas: TableColumn<Fuente>[] = [
  { id: "fuente", header: "Fuente" },
  { id: "programacion", header: "Programación" },
  { id: "ejecucion", header: "Última ejecución" },
  { id: "acciones", header: "Acciones" },
];
</script>

<template>
  <UTable
    :data="fuentes"
    :columns="columnas"
    caption="Cargas mensuales — primer día del mes, 04:00 UTC"
    class="rounded border border-border-subtle"
    :ui="{ caption: 'p-3 text-left font-medium', base: 'max-sm:table-fixed max-sm:text-xs', th: 'max-sm:px-1.5', td: 'max-sm:px-1.5' }"
  >
    <template #fuente-cell="{ row: { original: fuente } }">{{ NOMBRE_PRODUCTO[fuente.producto] }}</template>
    <template #programacion-cell="{ row: { original: fuente } }">{{ fuente.pausado ? "Pausada" : "Mensual UTC" }}</template>
    <template #ejecucion-cell="{ row: { original: fuente } }">
      {{ fuente.ultimaEjecucion?.estado ?? "Sin ejecuciones" }}
      <span v-if="fuente.ultimaEjecucion" class="block text-xs text-text-muted">
        {{ fuente.ultimaEjecucion.filas_procesadas }} indicadores · {{ fuente.ultimaEjecucion.filas_descartadas }} descartes
      </span>
      <span v-if="fuente.ultimaEjecucion?.mensaje_error" class="block wrap-anywhere text-error">{{ fuente.ultimaEjecucion.mensaje_error }}</span>
    </template>
    <template #acciones-cell="{ row: { original: fuente } }">
      <div class="flex flex-wrap gap-2">
        <UButton color="neutral" variant="ghost" class="underline" @click="emit('accion', fuente, 'importar')">Importar ahora</UButton>
        <UButton color="neutral" variant="ghost" class="underline" @click="emit('accion', fuente, 'pausar')">
          {{ fuente.pausado ? "Programar" : "Pausar" }}
        </UButton>
        <UButton
          v-if="fuente.ultimaEjecucion?.estado === 'failed'"
          color="neutral"
          variant="ghost"
          class="underline"
          @click="emit('accion', fuente, 'reintentar')"
        >
          Reintentar
        </UButton>
      </div>
    </template>
  </UTable>
</template>
