<script setup lang="ts">
import type { PuntualidadRuta } from '~/shared/types/route';
import { nombreMes } from '~/shared/utils/mesObservado';

defineProps<{ puntualidad: PuntualidadRuta }>();
</script>

<template>
  <div class="space-y-1.5 text-xs text-text-muted">
    <dl class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
      <dt>Período</dt>
      <dd class="text-text-main">{{ puntualidad.periodo ? nombreMes(puntualidad.periodo) : "—" }} · {{ puntualidad.aerolinea?.nombre ?? 'Todas las aerolíneas' }}</dd>
    </dl>
    <p v-if="puntualidad.datosDe" data-testid="datos-de-otro-mes">Datos de {{ nombreMes(puntualidad.datosDe) }}</p>
  </div>
</template>
