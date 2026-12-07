<script setup lang="ts">
import { PRESENTACION_ENTIDAD } from "../utils/entidadEtl";

defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: []; elegir: [categoria: "catalogo" | "operaciones"] }>();

const categorias = [
  {
    categoria: "catalogo" as const,
    titulo: "Catálogo",
    descripcion: "Países, aerolíneas, aeropuertos y rutas desde una URL o un archivo CSV, indicando qué columna es cada dato.",
    icono: "i-lucide-database",
  },
  {
    categoria: "operaciones" as const,
    titulo: PRESENTACION_ENTIDAD.otp_metrics.etiqueta,
    descripcion: "Vuelos y métricas de puntualidad por mes (AAAA-MM): OAG por tramos o BTS de EE. UU.",
    icono: PRESENTACION_ENTIDAD.otp_metrics.icono,
  },
];
</script>

<template>
  <UModal
    :open="open" title="Nueva fuente" description="Elegí qué tipo de datos va a cargar."
    @update:open="(abierto: boolean) => { if (!abierto) emit('close') }">
    <template #body>
      <div class="grid gap-3 sm:grid-cols-2">
        <button
          v-for="categoria in categorias" :key="categoria.categoria" type="button"
          class="flex cursor-pointer flex-col gap-2 rounded-xl border border-border-subtle bg-surface-card p-4 text-left transition-colors hover:border-border-hover focus-visible:outline-2 focus-visible:outline-primary"
          @click="emit('elegir', categoria.categoria)">
          <UIcon :name="categoria.icono" class="size-6 text-primary" />
          <span class="text-sm font-semibold">{{ categoria.titulo }}</span>
          <span class="text-xs text-text-muted">{{ categoria.descripcion }}</span>
        </button>
      </div>
    </template>
  </UModal>
</template>
