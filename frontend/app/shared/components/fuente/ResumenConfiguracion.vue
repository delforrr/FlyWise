<script setup lang="ts">
/**
 * Configuración de una fuente o de uno de sus productos: qué datos usa y cuándo se carga, con las
 * acciones para cambiarlo. Todas las páginas de fuente la presentan igual.
 */
defineProps<{ titulo?: string; filas: { dato: string; valor: string }[]; pausado: boolean }>();
const emit = defineEmits<{ editar: []; alternar: [] }>();
</script>

<template>
  <section class="space-y-3" :aria-label="titulo ?? 'Configuración'">
    <h3 v-if="titulo" class="font-semibold">{{ titulo }}</h3>
    <dl class="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[10rem_1fr]">
      <template v-for="fila in filas" :key="fila.dato">
        <dt class="text-text-muted">{{ fila.dato }}</dt>
        <dd class="break-words">{{ fila.valor }}</dd>
      </template>
    </dl>
    <div class="flex flex-wrap gap-2">
      <UButton color="neutral" variant="outline" icon="i-lucide-pencil" @click="emit('editar')">Editar configuración</UButton>
      <UButton
        color="neutral" variant="ghost"
        :icon="pausado ? 'i-lucide-play-circle' : 'i-lucide-pause'"
        @click="emit('alternar')">{{ pausado ? "Reanudar cargas programadas" : "Pausar cargas programadas" }}</UButton>
    </div>
  </section>
</template>
