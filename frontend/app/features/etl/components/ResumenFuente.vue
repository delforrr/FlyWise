<script setup lang="ts">
import type { DatoResumen } from "../utils/resumenFuente";

defineProps<{ datos: DatoResumen[] }>();
const TEXTO: Record<DatoResumen["tono"], string> = {
  success: "text-success",
  warning: "text-warning",
  error: "text-error",
  neutral: "text-text-muted",
};
</script>

<template>
  <dl class="grid gap-3 sm:grid-cols-3" aria-label="Resumen de la fuente">
    <div v-for="dato in datos" :key="dato.titulo" class="rounded-lg border border-border-subtle bg-surface-card p-4">
      <dt class="text-xs font-medium uppercase tracking-wide text-text-muted">{{ dato.titulo }}</dt>
      <dd class="mt-2 flex items-center gap-2 text-base font-semibold">
        <UIcon :name="dato.icono" class="size-4 shrink-0" :class="TEXTO[dato.tono]" />
        {{ dato.valor }}
      </dd>
      <dd v-if="dato.detalle" class="mt-1 break-words text-sm text-text-muted">{{ dato.detalle }}</dd>
    </div>
  </dl>
</template>
