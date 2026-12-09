<script setup lang="ts">
import type { FichaDestino } from "../types/turismo";

/** Introducción de la guía bajo la portada, a un largo de línea cómodo de leer. */
const props = defineProps<{ ficha: FichaDestino }>();
const guia = computed(() => props.ficha.guia);
</script>

<template>
  <div class="max-w-prose space-y-2">
    <template v-if="guia">
      <p v-if="guia.idioma === 'en'" class="flex items-center gap-1.5 text-xs text-warning">
        <UIcon name="i-lucide-languages" class="size-4" aria-hidden="true" />
        No hay guía en español para este destino: el contenido está en inglés.
      </p>
      <p v-if="guia.introduccion" :lang="guia.idioma" class="text-base leading-relaxed text-text-main/90 sm:text-lg">{{ guia.introduccion }}</p>
    </template>
    <p v-else-if="ficha.errores.includes('guia')" role="alert" class="text-sm text-error">
      La guía de viaje no respondió; el resto de la información sigue disponible.
    </p>
    <p v-else class="text-sm text-text-muted">Este destino todavía no tiene guía de viaje en Wikivoyage.</p>
  </div>
</template>
