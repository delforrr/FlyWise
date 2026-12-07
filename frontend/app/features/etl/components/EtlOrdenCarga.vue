<script setup lang="ts">
import { ORDEN_CARGA } from "../utils/ordenCarga";
import { PRESENTACION_ENTIDAD } from "../utils/entidadEtl";
import type { TargetEntity } from "../types/etl";

/** Orden recomendado de las cargas: cada paso necesita los anteriores. */
defineProps<{ actual?: TargetEntity; pausados?: TargetEntity[] }>();
</script>

<template>
  <div class="space-y-2 rounded-lg border border-border-subtle bg-surface-accent/50 p-3">
    <p class="text-sm font-semibold">Orden recomendado</p>
    <ol class="flex flex-wrap items-center gap-1.5">
      <li v-for="(entidad, indice) in ORDEN_CARGA" :key="entidad">
        <UBadge
          :color="entidad === actual ? 'primary' : pausados?.includes(entidad) ? 'warning' : 'neutral'"
          :variant="entidad === actual ? 'solid' : 'subtle'"
          :aria-current="entidad === actual ? 'step' : undefined">
          {{ indice + 1 }}. {{ PRESENTACION_ENTIDAD[entidad].etiqueta }}{{ pausados?.includes(entidad) ? " (pausado)" : "" }}
        </UBadge>
      </li>
    </ol>
    <p class="text-sm text-text-muted">Las rutas necesitan que los aeropuertos ya estén cargados.</p>
    <p v-if="pausados?.length" role="alert" class="text-sm text-warning">
      Los pasos pausados no se van a cargar. Reanudalos primero si todavía no tienen datos.
    </p>
  </div>
</template>
