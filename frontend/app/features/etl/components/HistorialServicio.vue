<script setup lang="ts">
import type { TableColumn } from "@nuxt/ui";
import type { EstadoEjecucion } from "~/shared/types/ejecucion";
import { formatearCantidad, formatearFechaHora } from "~/shared/utils/formato";
import { reintentable } from "../composables/useHistorialServicio";
import type { EjecucionHistorial } from "../types/etl";
import { filasConErrores } from "../utils/resumenFuente";

/** Cargas terminadas de una fuente, de la más reciente a la más antigua, en una tabla plegable. */
defineProps<{ trabajos: EjecucionHistorial[]; cargando: boolean; error: boolean; reintentando?: string }>();
const abierto = defineModel<boolean>("abierto", { default: false });
const emit = defineEmits<{ actualizar: []; registro: [trabajo: EjecucionHistorial]; descartes: [trabajo: EjecucionHistorial]; reintentar: [trabajo: EjecucionHistorial] }>();

const RESULTADO: Record<EstadoEjecucion, { etiqueta: string; color: "success" | "warning" | "error" | "info" | "neutral" }> = {
  pending: { etiqueta: "En cola", color: "info" },
  running: { etiqueta: "En curso", color: "info" },
  ready: { etiqueta: "Publicando", color: "info" },
  completed: { etiqueta: "Bien", color: "success" },
  failed: { etiqueta: "Falló", color: "error" },
};
const resultado = (trabajo: EjecucionHistorial) =>
  trabajo.estado === "completed" && trabajo.conAdvertencias ? { etiqueta: "Muchos errores", color: "warning" as const } : RESULTADO[trabajo.estado];

function duracion(ms: number | null) {
  if (ms === null) return "—";
  const segundos = Math.max(1, Math.round(ms / 1000));
  if (segundos < 60) return `${segundos} s`;
  const minutos = Math.floor(segundos / 60);
  return minutos < 60 ? `${minutos} min ${segundos % 60} s` : `${Math.floor(minutos / 60)} h ${minutos % 60} min`;
}

const columnas: TableColumn<EjecucionHistorial>[] = [
  { id: "fecha", header: "Fecha" },
  { id: "resultado", header: "Resultado" },
  // Las cifras se alinean a la derecha para compararlas de un vistazo.
  { id: "duracion", header: "Duración", meta: { class: { th: "text-right", td: "text-right" } } },
  { id: "cargadas", header: "Cargadas", meta: { class: { th: "text-right", td: "text-right" } } },
  { id: "errores", header: "Con errores", meta: { class: { th: "text-right", td: "text-right" } } },
  { id: "acciones", header: "" },
];

function acciones(trabajo: EjecucionHistorial) {
  return [
    { label: "Ver registro", icon: "i-lucide-list", onSelect: () => emit("registro", trabajo) },
    ...(trabajo.filasDescartadas > 0 ? [{ label: "Ver descartes", icon: "i-lucide-file-text", onSelect: () => emit("descartes", trabajo) }] : []),
    ...(reintentable(trabajo) ? [{ label: "Reintentar", icon: "i-lucide-rotate-cw", onSelect: () => emit("reintentar", trabajo) }] : []),
  ];
}
</script>

<template>
  <UCollapsible v-model:open="abierto" class="rounded-lg border border-border-subtle">
    <UButton
      id="historial"
      block
      color="neutral"
      variant="ghost"
      icon="i-lucide-history"
      trailing-icon="i-lucide-chevron-down"
      class="group justify-start px-4 py-3"
      :ui="{ trailingIcon: 'ms-auto group-data-[state=open]:rotate-180 transition-transform' }"
    >
      Historial de cargas
      <span v-if="trabajos.length" class="text-text-muted">· {{ trabajos.length }}</span>
    </UButton>
    <template #content>
      <div class="space-y-2 border-t border-border-subtle p-2">
        <div class="flex items-center justify-between gap-2 px-2">
          <p v-if="error" role="alert" class="text-sm text-error">No se pudo actualizar el historial.</p>
          <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-refresh-cw" class="ms-auto" :loading="cargando" @click="emit('actualizar')">Actualizar</UButton>
        </div>
        <UEmpty v-if="!trabajos.length" variant="naked" icon="i-lucide-history" title="Todavía no terminó ninguna carga" />
        <UTable v-else :data="trabajos" :columns="columnas" class="text-sm" aria-label="Historial de cargas">
          <template #fecha-cell="{ row }"><span class="tabular-nums">{{ formatearFechaHora(row.original.iniciadoEn) }}</span></template>
          <template #resultado-cell="{ row }">
            <UBadge :color="resultado(row.original).color" variant="subtle" size="sm">{{ resultado(row.original).etiqueta }}</UBadge>
          </template>
          <template #duracion-cell="{ row }"><span class="tabular-nums">{{ duracion(row.original.durationMs) }}</span></template>
          <template #cargadas-cell="{ row }"><span class="tabular-nums">{{ formatearCantidad(row.original.filasProcesadas) }}</span></template>
          <template #errores-cell="{ row }">
            <span class="tabular-nums" :class="{ 'text-warning': filasConErrores(row.original) > 0 }">{{ formatearCantidad(filasConErrores(row.original)) }}</span>
          </template>
          <template #acciones-cell="{ row }">
            <div class="flex justify-end">
              <UDropdownMenu :items="acciones(row.original)" :content="{ align: 'end' }">
                <UButton
                  size="xs" color="neutral" variant="ghost" icon="i-lucide-ellipsis"
                  :loading="reintentando === row.original.id"
                  :aria-label="`Acciones de la carga del ${formatearFechaHora(row.original.iniciadoEn)}`" />
              </UDropdownMenu>
            </div>
          </template>
        </UTable>
      </div>
    </template>
  </UCollapsible>
</template>
