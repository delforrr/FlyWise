<script setup lang="ts">
import type { DatosPracticos } from "../types/turismo";

/** Datos prácticos de Wikidata: lo que falta en la fuente se muestra como «Sin dato». */
const props = defineProps<{ datos: DatosPracticos }>();
const filas = computed(() => [
  { termino: "Moneda", icono: "i-lucide-banknote", valor: props.datos.monedas.map((m) => (m.codigo ? `${m.nombre} (${m.codigo})` : m.nombre)).join(", ") },
  { termino: "Idiomas", icono: "i-lucide-languages", valor: props.datos.idiomas.join(", ") },
  { termino: "Huso horario", icono: "i-lucide-clock", valor: props.datos.husos.join(", ") },
  { termino: "Enchufes", icono: "i-lucide-plug", valor: props.datos.enchufes.join(", ") },
  { termino: "Prefijo telefónico", icono: "i-lucide-phone", valor: props.datos.prefijo ?? "" },
]);
</script>

<template>
  <dl class="grid gap-3 sm:grid-cols-2">
    <div v-for="fila in filas" :key="fila.termino" class="flex items-start gap-2.5">
      <UIcon :name="fila.icono" class="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
      <div>
        <dt class="text-xs text-text-muted">{{ fila.termino }}</dt>
        <dd class="text-sm font-medium text-text-main">{{ fila.valor || "Sin dato" }}</dd>
      </div>
    </div>
  </dl>
</template>
