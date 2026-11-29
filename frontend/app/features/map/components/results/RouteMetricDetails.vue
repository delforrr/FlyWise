<script setup lang="ts">
import type { PuntualidadRuta } from '~/shared/types/route';

defineProps<{ puntualidad: PuntualidadRuta }>();
</script>

<template>
  <div class="space-y-1.5 text-xs text-text-muted">
    <dl class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
      <dt>Período</dt>
      <dd class="text-text-main">{{ puntualidad.periodo }} · {{ puntualidad.aerolinea?.nombre ?? 'Todas las aerolíneas' }}</dd>
    </dl>
  </div>
</template>
