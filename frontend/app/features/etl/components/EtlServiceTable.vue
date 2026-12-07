<script setup lang="ts">
import { formatearFechaHora } from "~/shared/utils/formato";
import { resumenFilas } from "../utils/resumenFilas";
import type { TableColumn } from "@nuxt/ui";
import type { ProcesoEtl } from "../types/etl";
import { PRESENTACION_ENTIDAD } from "../utils/entidadEtl";
import EtlEstadoBadge from "./EtlEstadoBadge.vue";

interface Props {
  services: ProcesoEtl[];
}

defineProps<Props>();

/** Un servicio sin entidad declarada es de operaciones (OTP-15). */
const entidad = (servicio: ProcesoEtl) => PRESENTACION_ENTIDAD[servicio.entidadDestino ?? 'otp_metrics'];

const emit = defineEmits<{
  edit: [service: ProcesoEtl];
  duplicate: [id: string];
  delete: [service: ProcesoEtl];
  "toggle-status": [service: ProcesoEtl];
  "trigger-sync": [service: ProcesoEtl];
  history: [service: ProcesoEtl];
}>();

const columns: TableColumn<ProcesoEtl>[] = [
  {
    accessorKey: "nombre",
    id: "nombre",
    header: "Fuente",
  },
  {
    id: "entity",
    header: "Qué carga",
  },
  {
    id: "endpoint",
    header: "Origen",
  },
  {
    id: "schedule",
    header: "Frecuencia",
  },
  {
    accessorKey: "estado",
    id: "estado",
    header: "Estado",
  },
  {
    id: "ultima",
    header: "Última carga",
  },
  {
    id: "actions",
    header: "Acciones",
  },
];
</script>

<template>
  <div
    class="rounded-xl border border-border-subtle bg-surface-card overflow-hidden shadow-xs relative"
  >
    <UTable :data="services" :columns="columns" class="w-full text-xs font-sans">
      <!-- 1. Servicio / Dataset -->
      <template #nombre-cell="{ row }">
        <div class="flex items-center gap-2 min-w-44 max-w-56 py-1">
          <div
            class="w-7 h-7 rounded-lg bg-surface-accent border border-border-subtle flex items-center justify-center text-primary shrink-0"
          >
            <UIcon :name="row.original.icon" class="w-3.5 h-3.5" />
          </div>
          <div class="min-w-0">
            <div class="flex items-center gap-1.5">
              <span class="font-bold text-text-main block truncate text-xs" :title="row.original.nombre">
                {{ row.original.nombre }}
              </span>
              <UBadge
                v-if="row.original.esSistema"
                color="primary"
                variant="subtle"
                size="xs"
                class="font-mono text-4xs shrink-0"
              >
                Incluida
              </UBadge>
              <UBadge
                v-else
                color="neutral"
                variant="outline"
                size="xs"
                class="font-mono text-4xs shrink-0"
              >
                Propia
              </UBadge>
            </div>
            <span class="text-2xs text-text-muted block truncate font-mono" :title="row.original.proveedor">
              {{ row.original.proveedor }}
            </span>
          </div>
        </div>
      </template>

      <!-- 2. Entidad Destino -->
      <template #entity-cell="{ row }">
        <div class="min-w-28">
          <UBadge :color="entidad(row.original).color" variant="subtle" size="xs" class="gap-1 font-mono text-3xs">
            <UIcon :name="entidad(row.original).icono" class="w-3 h-3" />
            {{ entidad(row.original).etiqueta }}
          </UBadge>
        </div>
      </template>

      <!-- 3. Origen -->
      <template #endpoint-cell="{ row }">
        <span v-if="row.original.operacion">{{ row.original.operacion.proveedor }} · {{ row.original.operacion.periodo || 'Sin mes' }}</span>
        <span v-else-if="row.original.conexion?.tipoFuente === 'archivo'">Archivo que subís</span>
        <span v-else :title="row.original.conexion?.urlEndpoint">Descarga automática</span>
      </template>

      <!-- 4. Frecuencia -->
      <template #schedule-cell="{ row }">
        <div class="min-w-28 space-y-0.5">
          <span class="text-xs font-semibold text-text-main block truncate">
            {{ row.original.scheduleDescription }}
          </span>
        </div>
      </template>

      <!-- 5. Estado & Switch -->
      <template #estado-cell="{ row }">
        <div class="flex items-center gap-1.5 min-w-24">
          <EtlEstadoBadge :estado="row.original.estado" presentacion="compacta" :etiqueta="row.original.estado === 'running' ? 'Cargando' : undefined" />
          <UBadge v-if="row.original.pausado && row.original.estado !== 'pausado'" color="warning" variant="outline" size="xs">Pausado</UBadge>
        </div>
      </template>

      <template #ultima-cell="{ row }">
        <div v-if="row.original.lastRunAt" class="min-w-32 space-y-0.5">
          <span class="block text-text-main">{{ formatearFechaHora(row.original.lastRunAt) }}</span>
          <span class="block text-2xs text-text-muted">
            {{ resumenFilas(row.original.filasCargadas, row.original.filasDescartadas, row.original.filasExcluidas) }}
          </span>
        </div>
        <span v-else class="text-text-dim">Nunca se cargó</span>
      </template>

      <!-- 6. Acciones -->
      <template #actions-cell="{ row }">
        <div class="flex items-center gap-1 min-w-32 justify-end whitespace-nowrap">
          <UTooltip :text="row.original.conexion?.tipoFuente === 'archivo' ? 'Subir archivo' : 'Cargar ahora'">
            <UButton
              size="xs"
              variant="ghost"
              color="primary"
              :icon="row.original.conexion?.tipoFuente === 'archivo' ? 'i-lucide-upload' : 'i-lucide-play'"
              class="cursor-pointer"
              :aria-label="row.original.conexion?.tipoFuente === 'archivo' ? `Subir archivo para ${row.original.nombre}` : `Cargar ahora ${row.original.nombre}`"
              @click="emit('trigger-sync', row.original)"
            />
          </UTooltip>

          <UTooltip text="Historial del servicio">
            <UButton
              size="xs" variant="ghost" color="neutral" icon="i-lucide-history"
              :aria-label="`Historial de ${row.original.nombre}`" @click="emit('history', row.original)" />
          </UTooltip>
          <UTooltip text="Editar servicio">
            <UButton
              size="xs"
              variant="ghost"
              color="neutral"
              icon="i-lucide-pencil"
              class="cursor-pointer"
              :aria-label="`Editar ${row.original.nombre}`"
              @click="emit('edit', row.original)"
            />
          </UTooltip>

          <UTooltip v-if="!row.original.operacion" text="Duplicar configuración">
            <UButton
              size="xs"
              variant="ghost"
              color="neutral"
              icon="i-lucide-copy"
              class="cursor-pointer"
              :aria-label="`Duplicar ${row.original.nombre}`"
              @click="emit('duplicate', row.original.id)"
            />
          </UTooltip>

          <UTooltip
            :text="
              row.original.pausado
                ? 'Reanudar'
                : 'Pausar'
            "
          >
            <UButton
              size="xs"
              variant="ghost"
              :color="row.original.pausado ? 'success' : 'warning'"
              :icon="
                row.original.pausado
                  ? 'i-lucide-play-circle'
                  : 'i-lucide-pause'
              "
              class="cursor-pointer"
              :aria-label="`${row.original.pausado ? 'Reanudar' : 'Pausar'} ${row.original.nombre}`"
              @click="emit('toggle-status', row.original)"
            />
          </UTooltip>

          <UTooltip
            :text="
              row.original.esSistema
                ? 'Las fuentes incluidas no se pueden eliminar'
                : 'Eliminar'
            "
          >
            <UButton
              size="xs"
              variant="ghost"
              color="error"
              icon="i-lucide-trash-2"
              :disabled="row.original.esSistema"
              class="cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
              :aria-label="`Eliminar ${row.original.nombre}`"
              @click="emit('delete', row.original)"
            />
          </UTooltip>
        </div>
      </template>
    </UTable>
  </div>
</template>

<style scoped>
:deep(table) {
  border-collapse: separate;
  border-spacing: 0;
}

:deep(th:last-child) {
  position: sticky;
  right: 0;
  z-index: 20;
  background-color: var(--color-surface-card);
  border-left: 1px solid var(--color-border-subtle);
  box-shadow: -4px 0 8px -2px rgba(0, 0, 0, 0.08);
}

:deep(td:last-child) {
  position: sticky;
  right: 0;
  z-index: 10;
  background-color: var(--color-surface-card);
  border-left: 1px solid var(--color-border-subtle);
  box-shadow: -4px 0 8px -2px rgba(0, 0, 0, 0.08);
}

:deep(tr:hover td:last-child) {
  background-color: var(--color-surface-accent);
}
</style>
