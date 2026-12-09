<script setup lang="ts">
import type { TableColumn } from "@nuxt/ui";
import TablaPaginada from "~/shared/components/data/TablaPaginada.vue";
import SelectorMes from "~/shared/components/fuente/SelectorMes.vue";
import SelectorAeropuerto from "~/shared/components/pickers/SelectorAeropuerto.vue";
import SelectorCatalogo from "~/shared/components/pickers/SelectorCatalogo.vue";
import { textoCancelacion, textoDemora } from "~/shared/utils/metricasTramo";
import type { FiltrosOag, PuntualidadTramo } from "../types/oag";

const filtros = defineModel<FiltrosOag>({ required: true });
defineProps<{ filas: PuntualidadTramo[]; total: number; pagina: number; cargando: boolean; error?: string }>();
const emit = defineEmits<{ consultar: []; pagina: [numero: number] }>();

const numerica = { class: { th: "text-right", td: "text-right tabular-nums" } };
const columnas: TableColumn<PuntualidadTramo>[] = [
  { id: "tramo", header: "Tramo", cell: ({ row }) => `${row.original.origen ?? "—"} → ${row.original.destino ?? "—"}` },
  { id: "otp15", header: "Puntualidad", cell: ({ row }) => textoCancelacion(row.original.otp15), meta: numerica },
  { id: "cancelacion", header: "Cancelación", cell: ({ row }) => textoCancelacion(row.original.tasaCancelacion), meta: numerica },
  { id: "demora", header: "Demora", cell: ({ row }) => textoDemora(row.original.demoraPromedioMin), meta: numerica },
  { id: "fuente", header: "Fuente", cell: ({ row }) => row.original.fuentes.join(", ") },
];
</script>

<template>
  <form class="grid gap-4 rounded-lg bg-surface-card p-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Consultar puntualidad" @submit.prevent="emit('consultar')">
    <UFormField label="Mes" required>
      <SelectorMes v-model="filtros.periodo" label="Mes" />
    </UFormField>
    <UFormField label="Origen">
      <SelectorAeropuerto v-model="filtros.origenId" label="Origen" />
    </UFormField>
    <UFormField label="Destino">
      <SelectorAeropuerto v-model="filtros.destinoId" label="Destino" />
    </UFormField>
    <UFormField label="Aerolínea">
      <SelectorCatalogo v-model="filtros.aerolineaId" recurso="aerolineas" label="Aerolínea" />
    </UFormField>
    <UButton type="submit" color="neutral" icon="i-lucide-search" class="justify-self-start" :disabled="cargando">Consultar</UButton>
  </form>
  <UAlert v-if="error" color="error" variant="subtle" :description="error" role="alert" />
  <TablaPaginada
    v-else
    :pagina="pagina"
    :filas="filas"
    :columnas="columnas"
    :total="total"
    :cargando="cargando"
    unidad="tramos"
    titulo="Puntualidad por tramo"
    :vacio="{ titulo: 'Sin puntualidad', descripcion: 'No hay métricas para este mes y filtros.', icono: 'i-lucide-chart-no-axes-column' }"
    @update:pagina="emit('pagina', $event)"
  />
</template>
